import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// --------------------------------------------------
// Convert normal text to Base64URL
// Required by Gmail API
// --------------------------------------------------
function base64UrlEncode(text: string): string {
  const bytes = new TextEncoder().encode(text);

  let binary = "";

  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  const base64 = btoa(binary);

  return base64
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

// --------------------------------------------------
// Get a fresh Gmail access token using refresh token
// --------------------------------------------------
async function getGmailAccessToken(): Promise<string> {
  const clientId = Deno.env.get("GOOGLE_CLIENT_ID");
  const clientSecret = Deno.env.get("GOOGLE_CLIENT_SECRET");
  const refreshToken = Deno.env.get("GOOGLE_REFRESH_TOKEN");

  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error(
      "Gmail OAuth credentials are not configured."
    );
  }

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });

  const response = await fetch(
    "https://oauth2.googleapis.com/token",
    {
      method: "POST",
      headers: {
        "Content-Type":
          "application/x-www-form-urlencoded",
      },
      body,
    }
  );

  const result = await response.json();

  if (!response.ok || !result.access_token) {
    console.error("Google token error:", result);

    throw new Error(
      result.error_description ||
        "Unable to obtain Gmail access token."
    );
  }

  return result.access_token;
}

// --------------------------------------------------
// Send email using Gmail API
// --------------------------------------------------
async function sendGmailEmail(
  accessToken: string,
  from: string,
  to: string,
  subject: string,
  body: string
) {
  const email = [
    `From: ${from}`,
    `To: ${to}`,
    `Subject: ${subject}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "",
    body,
  ].join("\r\n");

  const raw = base64UrlEncode(email);

  const response = await fetch(
    "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        raw,
      }),
    }
  );

  const result = await response.json();

  if (!response.ok) {
    console.error("Gmail API error:", result);

    throw new Error(
      result.error?.message ||
        "Failed to send email using Gmail API."
    );
  }

  return result;
}

// --------------------------------------------------
// Supabase Edge Function
// --------------------------------------------------
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: corsHeaders,
    });
  }

  try {
    const { ticketId } = await req.json();

    if (!ticketId) {
      throw new Error("Ticket ID is required.");
    }

    // --------------------------------------------------
    // Supabase configuration
    // --------------------------------------------------

    const supabaseUrl =
      Deno.env.get("SUPABASE_URL");

    const serviceRoleKey =
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !serviceRoleKey) {
      throw new Error(
        "Supabase environment variables are not configured."
      );
    }

    const supabase = createClient(
      supabaseUrl,
      serviceRoleKey
    );

    // --------------------------------------------------
    // Get ticket
    // --------------------------------------------------

    const { data: ticket, error: ticketError } =
      await supabase
        .from("tickets")
        .select(`
          id,
          ticket_code,
          customer_id,
          otp,
          otp_verified,
          otp_created_at,
          otp_expires_at
        `)
        .eq("id", ticketId)
        .eq("is_deleted", false)
        .single();

    if (ticketError || !ticket) {
      throw new Error(
        ticketError?.message ||
          "Ticket not found."
      );
    }

    // --------------------------------------------------
    // Get customer
    // --------------------------------------------------

    const { data: customer, error: customerError } =
      await supabase
        .from("customers")
        .select(`
          id,
          customer_name,
          email
        `)
        .eq("id", ticket.customer_id)
        .eq("is_deleted", false)
        .single();

    if (customerError || !customer) {
      throw new Error(
        customerError?.message ||
          "Customer not found."
      );
    }

    if (!customer.email?.trim()) {
      throw new Error(
        "Customer email address is not available."
      );
    }

    const customerEmail =
      customer.email.trim();

    // --------------------------------------------------
    // Generate OTP
    // --------------------------------------------------

    const otp = Math.floor(
      100000 + Math.random() * 900000
    ).toString();

    // --------------------------------------------------
    // Create timestamps
    // --------------------------------------------------

    const createdAt = new Date();

    const expiresAt = new Date(
      createdAt.getTime() + 10 * 60 * 1000
    );

    // --------------------------------------------------
    // Save OTP
    // --------------------------------------------------

    const { error: updateError } =
      await supabase
        .from("tickets")
        .update({
          otp,
          otp_verified: false,
          otp_created_at:
            createdAt.toISOString(),
          otp_expires_at:
            expiresAt.toISOString(),
        })
        .eq("id", ticketId);

    if (updateError) {
      throw new Error(
        `Unable to save OTP: ${updateError.message}`
      );
    }

    // --------------------------------------------------
    // Gmail configuration
    // --------------------------------------------------

    const gmailUser =
      Deno.env.get("GMAIL_USER");

    if (!gmailUser) {
      throw new Error(
        "GMAIL_USER is not configured."
      );
    }

    // --------------------------------------------------
    // Get fresh Gmail access token
    // --------------------------------------------------

    const accessToken =
      await getGmailAccessToken();

    // --------------------------------------------------
    // Email content
    // --------------------------------------------------

    const subject =
      `INTERO Service - OTP for Ticket ${ticket.ticket_code}`;

    const emailBody = `
Dear ${customer.customer_name},

Your OTP for INTERO Service Ticket ${ticket.ticket_code} is:

${otp}

This OTP is valid for 10 minutes.

Please do not share this OTP with anyone.

Regards,
INTERO Service Team
    `.trim();

    // --------------------------------------------------
    // Send through Gmail API
    // --------------------------------------------------

    await sendGmailEmail(
      accessToken,
      gmailUser,
      customerEmail,
      subject,
      emailBody
    );

    // --------------------------------------------------
    // Success
    // --------------------------------------------------

    return new Response(
      JSON.stringify({
        success: true,
        message: "OTP sent successfully.",
      }),
      {
        headers: {
          ...corsHeaders,
          "Content-Type":
            "application/json",
        },
        status: 200,
      }
    );

  } catch (error) {
    console.error(
      "send-ticket-otp error:",
      error
    );

    return new Response(
      JSON.stringify({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to send OTP.",
      }),
      {
        headers: {
          ...corsHeaders,
          "Content-Type":
            "application/json",
        },
        status: 400,
      }
    );
  }
});