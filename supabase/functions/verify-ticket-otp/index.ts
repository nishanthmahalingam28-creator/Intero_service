import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: corsHeaders,
    });
  }

  try {
    const { ticketId, otp } = await req.json();

    // ---------------------------------------------
    // Validate input
    // ---------------------------------------------

    if (!ticketId) {
      throw new Error("Ticket ID is required.");
    }

    if (!otp) {
      throw new Error("OTP is required.");
    }

    const enteredOtp = String(otp).trim();

    if (!/^\d{6}$/.test(enteredOtp)) {
      throw new Error("OTP must be a 6-digit number.");
    }

    // ---------------------------------------------
    // Supabase configuration
    // ---------------------------------------------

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

    // ---------------------------------------------
    // Get ticket OTP information
    // ---------------------------------------------

    const { data: ticket, error: ticketError } =
      await supabase
        .from("tickets")
        .select(`
          id,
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

    // ---------------------------------------------
    // Already verified?
    // ---------------------------------------------

    if (ticket.otp_verified === true) {
      return new Response(
        JSON.stringify({
          success: true,
          verified: true,
          message: "OTP already verified.",
        }),
        {
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
          },
          status: 200,
        }
      );
    }

    // ---------------------------------------------
    // Check whether OTP exists
    // ---------------------------------------------

    if (!ticket.otp) {
      throw new Error(
        "No OTP has been generated for this ticket."
      );
    }

    // ---------------------------------------------
    // Check expiry
    // ---------------------------------------------

    if (!ticket.otp_expires_at) {
      throw new Error(
        "OTP expiry information is missing."
      );
    }

    const expiresAt =
      new Date(ticket.otp_expires_at);

    if (new Date() > expiresAt) {
      throw new Error(
        "OTP has expired. Please request a new OTP."
      );
    }

    // ---------------------------------------------
    // Compare OTP
    // ---------------------------------------------

    if (enteredOtp !== String(ticket.otp)) {
      throw new Error(
        "Invalid OTP. Please check the OTP and try again."
      );
    }

    // ---------------------------------------------
    // OTP is correct
    // ---------------------------------------------

    const { error: updateError } =
      await supabase
        .from("tickets")
        .update({
          otp_verified: true,
        })
        .eq("id", ticketId);

    if (updateError) {
      throw new Error(
        `Unable to verify OTP: ${updateError.message}`
      );
    }

    // ---------------------------------------------
    // Success
    // ---------------------------------------------

    return new Response(
      JSON.stringify({
        success: true,
        verified: true,
        message: "OTP verified successfully.",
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
      "verify-ticket-otp error:",
      error
    );

    return new Response(
      JSON.stringify({
        success: false,
        verified: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to verify OTP.",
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