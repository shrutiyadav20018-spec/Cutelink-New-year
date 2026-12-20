-- CuteLink Christmas & New Year Maker — Supabase schema
-- Run this in Supabase → SQL Editor (once).
--
-- Security model
--   * The browser NEVER talks to Supabase directly. All reads/writes go through
--     the Node server, which uses the service-role key (kept server-side only).
--   * Row Level Security is enabled with NO policies for anon/authenticated roles,
--     so the public anon key (if ever exposed) can read or write nothing.
--   * Draft cards are editable only by whoever holds the card's secret edit token
--     (only its SHA-256 hash is stored here).
--   * Payment is by UPI QR: the customer submits the UTR, the admin approves it,
--     and only then is the unguessable share_token generated.

create extension if not exists pgcrypto;

create table if not exists public.cards (
  id                  uuid primary key default gen_random_uuid(),
  template_id         text not null check (template_id in (
                         'christmas-wonderland','snowy-christmas','santas-surprise','magical-winter-night',
                         'cozy-christmas','golden-new-year','midnight-celebration','fireworks-wishes',
                         'a-year-with-you','my-best-year')),
  sender_name         text not null default '' check (char_length(sender_name) <= 60),
  receiver_name       text not null default '' check (char_length(receiver_name) <= 60),
  music               text not null default 'jingle-bells',
  content             jsonb not null default '{}'::jsonb,       -- custom messages, letters, lists, photo ids per page
  photos              jsonb not null default '[]'::jsonb,       -- [{id, path, type, bytes, w, h}] storage references
  edit_token_hash     text not null,
  amount_paise        integer not null,
  payment_id          text unique,                               -- e.g. upi_<UTR>; one payment unlocks one card
  payment_status      text not null default 'unpaid'
                        check (payment_status in ('unpaid','review','paid','failed')),
  manual_utr          text unique,                               -- 12-digit UTR the customer submitted
  manual_status       text not null default 'none'
                        check (manual_status in ('none','submitted','approved','rejected')),
  manual_note         text,                                      -- reason shown to the customer on rejection
  manual_submitted_at timestamptz,
  publication_status  text not null default 'draft'
                        check (publication_status in ('draft','published')),
  share_token         text unique,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  published_at        timestamptz,
  -- a card can only be published if it is paid and has a share token
  constraint published_requires_payment check (
    publication_status = 'draft'
    or (payment_status = 'paid' and payment_id is not null and share_token is not null)
  )
);

create index if not exists cards_share_token_idx on public.cards (share_token) where share_token is not null;
create index if not exists cards_manual_pending_idx on public.cards (manual_submitted_at) where manual_status = 'submitted';

-- Log of approved payments
create table if not exists public.payments (
  id          bigint generated always as identity primary key,
  card_id     uuid references public.cards(id) on delete set null,
  reference   text not null unique,                             -- manual_<UTR>
  utr         text unique,
  status      text not null,
  amount      integer,
  currency    text,
  method      text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Lock everything down: RLS on, no policies => only the service role can access.
alter table public.cards    enable row level security;
alter table public.payments enable row level security;
revoke all on public.cards    from anon, authenticated;
revoke all on public.payments from anon, authenticated;

-- Private storage bucket for card photos (served through the Node server only).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('card-photos', 'card-photos', false, 3145728, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

-- ------------------------------------------------------------------
-- Already ran an OLDER version of this file (with Razorpay columns)?
-- If you have no real cards yet, the simplest fix is to start fresh:
--   drop table if exists public.payments; drop table if exists public.cards;
-- then run this whole file again.
-- ------------------------------------------------------------------
