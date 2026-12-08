import { supabase } from '@/lib/supabase';
import type { TicketFeedback } from '@/types';

export async function getFeedbackForTicket(ticketId: string): Promise<TicketFeedback | null> {
  const { data, error } = await supabase
    .from('ticket_feedback')
    .select('*')
    .eq('ticket_id', ticketId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as TicketFeedback) ?? null;
}

export async function submitFeedback(input: {
  ticketId: string;
  customerId: string;
  warehouseId?: string | null;
  rating: number;
  comments: string;
}): Promise<TicketFeedback> {
  const { data, error } = await supabase
    .from('ticket_feedback')
    .insert({
      ticket_id: input.ticketId,
      customer_id: input.customerId,
      warehouse_id: input.warehouseId ?? null,
      rating: input.rating,
      comments: input.comments,
    })
    .select('*')
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error('Failed to submit feedback');
  return data as TicketFeedback;
}
