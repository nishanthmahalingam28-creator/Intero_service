import { supabase } from '@/lib/supabase';
import { getMyCustomerRecords, listMyProducts } from '@/services/customerService';
import { addHistory, createTicket, listTickets, getTicket, uploadTicketImage } from '@/services/ticketService';
import { getFeedbackForTicket, submitFeedback } from '@/services/feedbackService';
import type { Customer, Product, TicketWithRelations, TicketFeedback } from '@/types';

export async function getMyProfile(): Promise<Customer | null> {
  return getMyCustomerRecords().then((r) => r[0] ?? null);
}

export async function getMyProducts(): Promise<Product[]> {
  return listMyProducts();
}

export async function getMyTickets(): Promise<TicketWithRelations[]> {
  const records = await getMyCustomerRecords();
  if (records.length === 0) return [];
  const allTickets: TicketWithRelations[] = [];
  for (const rec of records) {
    const tickets = await listTickets({ customerId: rec.id });
    allTickets.push(...tickets);
  }
  // Sort by created_at descending
  allTickets.sort((a, b) => new Date(b.created_date).getTime() - new Date(a.created_date).getTime());
  return allTickets;
}

export async function getMyTicketDetail(ticketId: string): Promise<TicketWithRelations> {
  const ticket = await getTicket(ticketId);
  const records = await getMyCustomerRecords();
  const ownsTicket = records.some((r) => r.id === ticket.customer_id);
  if (!ownsTicket) {
    throw new Error('You do not have access to this ticket.');
  }
  return ticket;
}

export async function raiseComplaint(input: {
  productId: string;
  complaint: string;
  category: string;
  preferredVisitDate?: string;
  imageFiles?: File[];
}): Promise<TicketWithRelations> {
  const records = await getMyCustomerRecords();
  if (records.length === 0) throw new Error('Customer profile not found. Please contact support.');

  const { data: product } = await supabase
    .from('products')
    .select('id, warehouse_id, customer_id')
    .eq('id', input.productId)
    .maybeSingle();
  if (!product) throw new Error('Product not found or not yours.');

  // Ensure the product belongs to one of the customer's records
  const productCustomerId = (product as { customer_id: string }).customer_id;
  const ownsProduct = records.some((r) => r.id === productCustomerId);
  if (!ownsProduct) throw new Error('Product not found or not yours.');

  const whId = (product as { warehouse_id: string | null }).warehouse_id ?? records[0].warehouse_id;

  const createdTicket = await createTicket({
    customerId: productCustomerId,
    productId: input.productId,
    complaint: input.complaint,
    priority: 'medium',
    category: input.category,
    preferredVisitDate: input.preferredVisitDate,
    warehouseId: whId,
  });

  if (input.imageFiles && input.imageFiles.length > 0) {
    const uploadedUrls = [] as string[];
    for (const file of input.imageFiles) {
      const url = await uploadTicketImage(file, createdTicket.id);
      uploadedUrls.push(url);
    }

    if (uploadedUrls.length > 0) {
      await addHistory({
        ticketId: createdTicket.id,
        status: createdTicket.status,
        comments: 'Customer attached supporting images for the complaint.',
        imageUrls: uploadedUrls,
      });
    }
  }

  const tickets = await getMyTickets();
  return getMyTicketDetail(tickets[0].id);
}

export async function getMyFeedback(ticketId: string): Promise<TicketFeedback | null> {
  return getFeedbackForTicket(ticketId);
}

export async function submitMyFeedback(input: {
  ticketId: string;
  rating: number;
  comments: string;
}): Promise<TicketFeedback> {
  const records = await getMyCustomerRecords();
  if (records.length === 0) throw new Error('Customer profile not found.');
  const ticket = await getMyTicketDetail(input.ticketId);
  if (ticket.status !== 'closed') throw new Error('Feedback can only be submitted after a ticket is closed.');
  const existing = await getFeedbackForTicket(input.ticketId);
  if (existing) throw new Error('You have already submitted feedback for this ticket.');

  const matchingRecord = records.find((r) => r.id === ticket.customer_id) ?? records[0];

  return submitFeedback({
    ticketId: input.ticketId,
    customerId: matchingRecord.id,
    warehouseId: matchingRecord.warehouse_id,
    rating: input.rating,
    comments: input.comments,
  });
}
