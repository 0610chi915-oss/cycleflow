-- Allow every accepted Bestie to respond once to the same broadcast.
-- The previous uniqueness rule on notification_id allowed only the first Bestie
-- to respond, even when the owner had multiple accepted relationships.

alter table public.bestie_responses
  drop constraint if exists bestie_responses_one_per_notification;

alter table public.bestie_responses
  drop constraint if exists bestie_responses_one_per_responder;

alter table public.bestie_responses
  add constraint bestie_responses_one_per_responder
  unique (notification_id, responder_id);

comment on constraint bestie_responses_one_per_responder on public.bestie_responses is
  'Each accepted Bestie may send one preset response per status notification.';
