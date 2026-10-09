-- Happy Wife Wishlist & Price Tracker Schema
-- Run this in your Supabase SQL Editor if connecting a cloud database

create table if not exists public.wishlist_items (
  id uuid primary key default gen_random_uuid(),
  url text not null,
  title text not null,
  brand_vendor text not null default 'Store',
  current_price numeric(10, 2) not null default 0.00,
  original_price numeric(10, 2) not null default 0.00,
  currency text not null default '$',
  image_url text not null default '',
  additional_images text[] default array[]::text[],
  status text not null default 'idea', -- 'idea', 'planned', 'purchased', 'delivered'
  priority text not null default 'must_have', -- 'must_have', 'dream_item', 'nice_to_have'
  is_secret boolean not null default false, -- Surprise Gift mode
  variant_notes text,
  target_price numeric(10, 2),
  occasion text default 'Birthday',
  has_price_drop boolean not null default false,
  last_checked_at timestamptz default now(),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.price_history (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.wishlist_items(id) on delete cascade,
  price numeric(10, 2) not null,
  currency text not null default '$',
  checked_at timestamptz default now()
);

-- Indexing for fast filtering
create index if not exists idx_wishlist_status on public.wishlist_items(status);
create index if not exists idx_wishlist_secret on public.wishlist_items(is_secret);
create index if not exists idx_wishlist_price_drop on public.wishlist_items(has_price_drop);
create index if not exists idx_price_history_item on public.price_history(item_id, checked_at);

-- Row Level Security (RLS)
alter table public.wishlist_items enable row level security;
alter table public.price_history enable row level security;

-- Default public access policy for shared household use (adjust with auth.uid() when user logins are enabled)
create policy "Allow all operations for wishlist items" on public.wishlist_items
  for all using (true) with check (true);

create policy "Allow all operations for price history" on public.price_history
  for all using (true) with check (true);
