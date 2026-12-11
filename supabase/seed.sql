-- =============================================================================
-- Local demo data. Runs automatically on `supabase db reset` / first `supabase start`.
-- Showcase: the Pidol's family of brands (Pidol's Bakeshop, Krispy Papi). Brand names are used for a
-- demo only; every branch, person, price and figure below is sample data, not the brands' real business.
--
-- Demo logins (password for all: Demo123!)
--   franchisor@demo.com  head office (franchisor)  -> /franchisor-dashboard
--   admin@demo.com       head office (admin)
--   franchisee@demo.com  Maria, owns 2 branches   -> /franchisee-dashboard
--   juan@demo.com        Juan, owns 1 branch
--   ana@demo.com         Ana, owns 1 branch
--   applicant@demo.com   prospective franchisee with an application under review
-- =============================================================================

select setseed(0.42);  -- deterministic "random" sample numbers

-- -----------------------------------------------------------------------------
-- Auth users (profiles are created by the on_auth_user_created trigger)
-- -----------------------------------------------------------------------------
with u(id, email, full_name) as (values
  ('11111111-1111-1111-1111-000000000001'::uuid, 'franchisor@demo.com', 'John Franchisor'),
  ('11111111-1111-1111-1111-000000000002'::uuid, 'admin@demo.com',      'Admin User'),
  ('11111111-1111-1111-1111-000000000003'::uuid, 'franchisee@demo.com', 'Maria Santos'),
  ('11111111-1111-1111-1111-000000000004'::uuid, 'juan@demo.com',       'Juan Dela Cruz'),
  ('11111111-1111-1111-1111-000000000005'::uuid, 'ana@demo.com',        'Ana Reyes'),
  ('11111111-1111-1111-1111-000000000006'::uuid, 'applicant@demo.com',  'Pedro Garcia')
), ins as (
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, recovery_token, email_change_token_new, email_change,
                          email_change_token_current, phone_change, phone_change_token, reauthentication_token,
                          is_sso_user, is_anonymous)
  select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', email,
         extensions.crypt('Demo123!', extensions.gen_salt('bf')), now(),
         '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', full_name),
         now() - interval '120 days', now(), '', '', '', '', '', '', '', '', false, false
  from u returning id, email
)
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), id, id::text, jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true),
       'email', now(), now(), now()
from ins;

-- -----------------------------------------------------------------------------
-- Organization & roles
-- -----------------------------------------------------------------------------
insert into public.organizations (id, name, description, contact_email, contact_phone, type, address) values
  ('22222222-0000-0000-0000-000000000001', 'Pidol''s Family Franchising (demo)', 'Demo head office for the Pidol''s family of brands',
   'hq@pidols.demo', '+63 2 8000 1234', 'franchisor',
   '{"street":"123 Demo Ave","city":"Quezon City","province":"Metro Manila","postal_code":"1100"}');

update public.user_profiles set role = 'franchisor', organization_id = '22222222-0000-0000-0000-000000000001', phone = '+63 917 000 0001'
 where id = '11111111-1111-1111-1111-000000000001';
update public.user_profiles set role = 'admin', organization_id = '22222222-0000-0000-0000-000000000001'
 where id = '11111111-1111-1111-1111-000000000002';
update public.user_profiles set phone = '+63 917 000 0003' where id = '11111111-1111-1111-1111-000000000003';
update public.user_profiles set phone = '+63 917 000 0004' where id = '11111111-1111-1111-1111-000000000004';
update public.user_profiles set phone = '+63 917 000 0005' where id = '11111111-1111-1111-1111-000000000005';
update public.user_profiles set role = 'user' where id = '11111111-1111-1111-1111-000000000006';

insert into public.organization_members (organization_id, user_id, role) values
  ('22222222-0000-0000-0000-000000000001', '11111111-1111-1111-1111-000000000001', 'owner'),
  ('22222222-0000-0000-0000-000000000001', '11111111-1111-1111-1111-000000000002', 'admin');

-- -----------------------------------------------------------------------------
-- Brands & packages
-- -----------------------------------------------------------------------------
insert into public.franchises (id, organization_id, owner_id, name, brand, brand_name, slug, description, category,
                               investment_range_min, investment_range_max, franchise_fee, royalty_rate, marketing_fee_rate,
                               support_provided, requirements, contact_email, featured, status) values
  ('33333333-0000-0000-0000-000000000001', '22222222-0000-0000-0000-000000000001', '11111111-1111-1111-1111-000000000001',
   'Pidol''s Bakeshop', 'Pidol''s Bakeshop', 'Pidol''s Bakeshop', 'pidols-bakeshop', 'Neighbourhood bakeshop: pandesal, Spanish bread, double cheese bread', 'Bakery',
   300000, 900000, 150000, 5.00, 2.00, '{Training,"Baker certification","Site selection","Marketing kit"}', '{"Min. 15 sqm with oven area","Residential or school-zone foot traffic"}',
   'franchise@pidols.demo', true, 'active'),
  ('33333333-0000-0000-0000-000000000002', '22222222-0000-0000-0000-000000000001', '11111111-1111-1111-1111-000000000001',
   'Krispy Papi', 'Krispy Papi', 'Krispy Papi', 'krispy-papi', 'Everyday Filipino food: sisig, bagnet, rice and soup, halo-halo', 'Filipino Food',
   600000, 1800000, 300000, 6.00, 2.00, '{Training,"Kitchen setup","Opening support"}', '{"Min. 30 sqm","Ground floor frontage"}',
   'franchise@krispypapi.demo', true, 'active');

insert into public.franchise_packages (id, franchise_id, name, package_type, description, initial_fee, monthly_royalty_rate,
                                       marketing_fee_rate, max_locations, support_level, training_hours,
                                       equipment_included, marketing_materials_included, sort_order) values
  ('44444444-0000-0000-0000-000000000001', '33333333-0000-0000-0000-000000000001', 'Bakeshop Kiosk', 'starter', 'Display kiosk supplied by a partner bakeshop', 300000, 5, 2, 1, 'standard', 24, true, true, 1),
  ('44444444-0000-0000-0000-000000000002', '33333333-0000-0000-0000-000000000001', 'Full Bakeshop', 'standard', 'Bakeshop with oven, proofer and display', 750000, 5, 2, 2, 'standard', 48, true, true, 2),
  ('44444444-0000-0000-0000-000000000003', '33333333-0000-0000-0000-000000000002', 'Dine-in Restaurant', 'standard', 'Full kitchen and 30-seat dining area', 1500000, 6, 2, 1, 'premium', 60, true, true, 1),
  ('44444444-0000-0000-0000-000000000004', '33333333-0000-0000-0000-000000000002', 'Express Counter', 'starter', 'Counter-service setup, rice meals and halo-halo', 600000, 6, 2, 1, 'standard', 24, true, false, 2);

-- -----------------------------------------------------------------------------
-- Branches. Maria owns two; dashboards read metadata.primary_location_id.
-- -----------------------------------------------------------------------------
insert into public.franchise_locations (id, franchise_id, franchisee_id, name, location_code, address, city, state, postal_code,
                                        phone, email, status, opening_date, monthly_revenue, shipping_zone, square_footage) values
  ('55555555-0000-0000-0000-000000000001', '33333333-0000-0000-0000-000000000001', '11111111-1111-1111-1111-000000000003',
   'Pidol''s Bakeshop - Dasmariñas', 'PB-DAS-01', 'Aguinaldo Hwy, Salitran', 'Dasmariñas City', 'Cavite', '4114',
   '+63 46 800 1001', 'dasmarinas@pidols.demo', 'open', current_date - 400, 185000, 'CAL', 20),
  ('55555555-0000-0000-0000-000000000002', '33333333-0000-0000-0000-000000000002', '11111111-1111-1111-1111-000000000003',
   'Krispy Papi - Silang', 'KP-SIL-01', 'Aguinaldo Hwy, Biga', 'Silang', 'Cavite', '4118',
   '+63 46 800 1002', 'silang@krispypapi.demo', 'open', current_date - 250, 420000, 'CAL', 45),
  ('55555555-0000-0000-0000-000000000003', '33333333-0000-0000-0000-000000000001', '11111111-1111-1111-1111-000000000004',
   'Pidol''s Bakeshop - Angeles', 'PB-ANG-01', 'MacArthur Hwy, Balibago', 'Angeles City', 'Pampanga', '2009',
   '+63 45 800 1003', 'angeles@pidols.demo', 'open', current_date - 300, 160000, 'NLZ', 18),
  ('55555555-0000-0000-0000-000000000004', '33333333-0000-0000-0000-000000000001', '11111111-1111-1111-1111-000000000005',
   'Pidol''s Bakeshop - Sto. Tomas', 'PB-STT-01', 'Maharlika Hwy, Poblacion', 'Santo Tomas', 'Batangas', '4234',
   '+63 43 800 1004', 'stotomas@pidols.demo', 'open', current_date - 180, 120000, 'CAL', 15),
  ('55555555-0000-0000-0000-000000000005', '33333333-0000-0000-0000-000000000002', '11111111-1111-1111-1111-000000000005',
   'Krispy Papi - Lipa', 'KP-LIP-01', 'J.P. Laurel Hwy, Marawoy', 'Lipa City', 'Batangas', '4217',
   '+63 43 800 1005', 'lipa@krispypapi.demo', 'construction', null, 0, 'CAL', 40);

update public.user_profiles set metadata = jsonb_build_object('primary_location_id', '55555555-0000-0000-0000-000000000001')
 where id = '11111111-1111-1111-1111-000000000003';
update public.user_profiles set metadata = jsonb_build_object('primary_location_id', '55555555-0000-0000-0000-000000000003')
 where id = '11111111-1111-1111-1111-000000000004';
update public.user_profiles set metadata = jsonb_build_object('primary_location_id', '55555555-0000-0000-0000-000000000004')
 where id = '11111111-1111-1111-1111-000000000005';

-- -----------------------------------------------------------------------------
-- Product catalog (head-office controlled prices)
-- -----------------------------------------------------------------------------
insert into public.product_categories (name, description, sort_order) values
  ('Baking Supplies', 'Flour, premixes and fillings', 1),
  ('Frozen Goods', 'Frozen meats', 2),
  ('Dry Goods', 'Rice, sauces, soup bases, dessert mixes', 3),
  ('Packaging', 'Cups, boxes, bags', 4),
  ('Equipment', 'Small equipment and spare parts', 5),
  ('Marketing', 'Signage and printed materials', 6);

insert into public.products (id, name, description, sku, category, subcategory, brand, price, cost, unit_of_measure,
                             minimum_order_quantity, maximum_order_quantity, reorder_level, featured, images)
select ('66666666-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid, name, descr, sku, cat, sub, brand, price, cost, uom,
       minq, maxq, reorder, featured, array['/placeholder.svg']
from (values
  (1,  'Pandesal Premix (25 kg)',     'Classic pandesal premix, 25 kg sack',      'PB-BAK-001', 'Baking Supplies', 'Premix',   'Pidol''s Bakeshop', 1650.00, 1200.00, 'sack', 2, 100, 20, true),
  (2,  'Monggo Filling (5 kg)',       'Sweet mung bean filling for monggo pandesal', 'PB-BAK-002', 'Baking Supplies', 'Fillings', 'Pidol''s Bakeshop', 780.00, 520.00, 'tub', 2, 60, 15, true),
  (3,  'Cheese Filling (2 kg)',       'Filling for double cheese bread',          'PB-BAK-003', 'Baking Supplies', 'Fillings', 'Pidol''s Bakeshop', 980.00, 700.00, 'tub', 2, 60, 10, false),
  (4,  'Malunggay Powder (1 kg)',     'Dried moringa leaf powder for malunggay pandesal', 'PB-BAK-004', 'Baking Supplies', 'Premix', 'Pidol''s Bakeshop', 620.00, 400.00, 'bag', 2, 40, 10, false),
  (5,  'Spanish Bread Filling (2 kg)','Butter-sugar filling for Spanish bread',   'PB-BAK-005', 'Baking Supplies', 'Fillings', 'Pidol''s Bakeshop', 540.00, 360.00, 'tub', 2, 50, 10, false),
  (6,  'Premium Rice (25 kg)',        'Well-milled rice, 25 kg sack',             'GEN-DRY-001','Dry Goods',       'Rice',     'Commissary Supply', 1450.00, 1200.00, 'sack', 1, 20, 4, false),
  (7,  'Sisig Mix (1 kg)',            'Pre-cooked pork sisig, frozen',            'KP-FRZ-001', 'Frozen Goods',    'Meats',    'Krispy Papi', 420.00, 290.00, 'pack', 5, 200, 20, true),
  (8,  'Bagnet Slab (1 kg)',          'Pre-boiled pork belly for bagnet, frozen', 'KP-FRZ-002', 'Frozen Goods',    'Meats',    'Krispy Papi', 560.00, 390.00, 'pack', 5, 200, 15, true),
  (9,  'Liver Sauce (1L)',            'House lechon-style liver sauce',           'KP-DRY-001', 'Dry Goods',       'Sauces',   'Krispy Papi', 240.00, 130.00, 'bottle', 2, 50, 8, false),
  (10, 'Halo-Halo Kit (x50)',         'Sweetened beans, nata, kaong and ube for 50 servings', 'KP-DRY-002', 'Dry Goods', 'Desserts', 'Krispy Papi', 1080.00, 760.00, 'kit', 1, 30, 5, false),
  (11, 'Printed Bread Bags (x1000)',  'Branded paper bags for pandesal',          'PB-PKG-001', 'Packaging',       'Bags',     'Pidol''s Bakeshop', 950.00, 620.00, 'case', 1, 40, 6, true),
  (12, 'Pork Broth Base (1 kg)',      'Concentrate for rice-and-soup meals',      'KP-DRY-003', 'Dry Goods',       'Soups',    'Krispy Papi', 380.00, 240.00, 'pack', 2, 60, 8, false),
  (13, 'Dessert Cups 16oz (x1000)',   'Clear cups with domed lids',               'GEN-PKG-001','Packaging',       'Cups',     'Commissary Supply', 2400.00, 1700.00, 'case', 1, 20, 3, false),
  (14, 'Kraft Meal Boxes (x500)',     'Branded kraft rice-meal boxes',            'GEN-PKG-002','Packaging',       'Boxes',    'Commissary Supply', 1850.00, 1300.00, 'case', 1, 20, 3, false),
  (15, 'Baking Tray Set',             'Set of 6 aluminium baking trays',          'PB-EQP-001', 'Equipment',       'Spare Parts','Pidol''s Bakeshop', 1650.00, 1100.00, 'set', 1, 5, 1, false),
  (16, 'Menu Board Refresh Kit',      'Printed menu panels, current season',      'GEN-MKT-001','Marketing',       'Signage',  'Commissary Supply', 1200.00, 700.00, 'kit', 1, 3, 0, false)
) as v(n, name, descr, sku, cat, sub, brand, price, cost, uom, minq, maxq, reorder, featured);

update public.products p set category_id = c.id from public.product_categories c where c.name = p.category;

-- -----------------------------------------------------------------------------
-- Inventory: head-office warehouse + branch stock (some deliberately low)
-- -----------------------------------------------------------------------------
insert into public.warehouses (id, name, code, address, city, state, manager_id) values
  ('77777777-0000-0000-0000-000000000001', 'Central Commissary - Cavite', 'WH-CAV', 'Governor''s Drive', 'General Trias', 'Cavite', '11111111-1111-1111-1111-000000000002');

insert into public.inventory_levels (warehouse_id, product_id, quantity_on_hand, reserved_quantity, reorder_level, max_stock_level, cost_per_unit, last_restocked_at)
select '77777777-0000-0000-0000-000000000001', id,
       case when sku = 'KP-DRY-002' then 3 else (40 + floor(random() * 300))::int end,
       floor(random() * 10)::int, greatest(reorder_level * 3, 5), reorder_level * 20, cost, now() - (random() * interval '20 days')
from public.products;

-- Branch stock: each branch carries its brand's products plus shared supplies
insert into public.inventory (location_id, product_id, current_stock, reserved_stock, reorder_level, max_stock, unit_cost, last_restocked_at)
select fl.id, p.id,
       case when random() < 0.25 then floor(random() * p.reorder_level)::int          -- low stock
            else (p.reorder_level + 5 + floor(random() * p.reorder_level * 3))::int end,
       0, p.reorder_level, p.reorder_level * 5, p.cost, now() - (random() * interval '14 days')
from public.franchise_locations fl
join public.franchises f on f.id = fl.franchise_id
join public.products p on (p.brand = f.brand or p.brand = 'Commissary Supply') and p.category <> 'Marketing'
where fl.status = 'open';

-- -----------------------------------------------------------------------------
-- Daily sales reports for the last 90 days (open branches only)
-- -----------------------------------------------------------------------------
insert into public.sales_records (franchise_location_id, sale_date, total_amount, items_sold, customer_count, payment_method, created_by, notes)
select fl.id, d::date,
       round(((fl.monthly_revenue / 30.0) * (0.7 + random() * 0.6)::numeric
             * case when extract(isodow from d) in (6, 7) then 1.25 else 1 end), 2),
       (fl.monthly_revenue / 30.0 / 85 * (0.7 + random() * 0.6))::int,
       (fl.monthly_revenue / 30.0 / 140 * (0.7 + random() * 0.6))::int,
       (array['cash','gcash','card','maya'])[1 + floor(random() * 4)::int],
       fl.franchisee_id, 'Daily sales report'
from public.franchise_locations fl
cross join generate_series(current_date - 89, current_date, interval '1 day') d
where fl.status = 'open' and d::date >= fl.opening_date;

-- Older reports were reviewed by head office; the last two days await review
update public.sales_records set status = 'approved', reviewed_by = '11111111-1111-1111-1111-000000000002',
       reviewed_at = sale_date + interval '1 day 9 hours'
 where sale_date < current_date - 1;

-- -----------------------------------------------------------------------------
-- Payment methods & addresses (Maria)
-- -----------------------------------------------------------------------------
insert into public.payment_methods (id, user_id, type, provider, provider_payment_method_id, is_default, metadata) values
  ('88888888-0000-0000-0000-000000000001', '11111111-1111-1111-1111-000000000003', 'bank_transfer', 'BDO', 'bank-demo-001', true,
   '{"nickname":"Business account","bank_name":"BDO","account_holder_name":"Maria Santos","account_number":"****4321"}'),
  ('88888888-0000-0000-0000-000000000002', '11111111-1111-1111-1111-000000000003', 'gcash', 'GCash', 'gcash-demo-001', false,
   '{"nickname":"GCash","gcash_number":"0917****003","gcash_account_name":"Maria Santos"}'),
  ('88888888-0000-0000-0000-000000000003', '11111111-1111-1111-1111-000000000004', 'gcash', 'GCash', 'gcash-demo-002', true,
   '{"nickname":"GCash","gcash_number":"0917****004","gcash_account_name":"Juan Dela Cruz"}');

insert into public.addresses (id, user_id, address_type, recipient_name, company_name, address_line_1, city, state_province,
                              postal_code, phone_number, nickname, is_default, delivery_instructions) values
  ('99999999-0000-0000-0000-000000000001', '11111111-1111-1111-1111-000000000003', 'both', 'Maria Santos', 'Pidol''s Bakeshop Dasmariñas',
   'Aguinaldo Hwy, Salitran', 'Dasmariñas City', 'Cavite', '4114', '+63 917 000 0003', 'Dasmariñas bakeshop', true,
   'Deliver to back door before 5 AM bake'),
  ('99999999-0000-0000-0000-000000000002', '11111111-1111-1111-1111-000000000003', 'shipping', 'Maria Santos', 'Krispy Papi Silang',
   'Aguinaldo Hwy, Biga', 'Silang', 'Cavite', '4118', '+63 917 000 0003', 'Silang restaurant', false, null),
  ('99999999-0000-0000-0000-000000000003', '11111111-1111-1111-1111-000000000004', 'both', 'Juan Dela Cruz', 'Pidol''s Bakeshop Angeles',
   'MacArthur Hwy, Balibago', 'Angeles City', 'Pampanga', '2009', '+63 917 000 0004', 'Angeles bakeshop', true, null);

-- -----------------------------------------------------------------------------
-- Orders across every status, with items, history, approvals, shipments
-- -----------------------------------------------------------------------------
insert into public.orders (id, order_number, franchise_location_id, created_by, status, order_type, priority,
                           payment_method_id, billing_address_id, shipping_address_id, order_notes, created_at)
values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'ORD-DEMO-0001', '55555555-0000-0000-0000-000000000001', '11111111-1111-1111-1111-000000000003', 'delivered',        'inventory', 'normal', '88888888-0000-0000-0000-000000000001', '99999999-0000-0000-0000-000000000001', '99999999-0000-0000-0000-000000000001', 'Weekly restock', now() - interval '40 days'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'ORD-DEMO-0002', '55555555-0000-0000-0000-000000000001', '11111111-1111-1111-1111-000000000003', 'delivered',        'inventory', 'normal', '88888888-0000-0000-0000-000000000001', '99999999-0000-0000-0000-000000000001', '99999999-0000-0000-0000-000000000001', 'Weekly restock', now() - interval '25 days'),
  ('aaaaaaaa-0000-0000-0000-000000000003', 'ORD-DEMO-0003', '55555555-0000-0000-0000-000000000002', '11111111-1111-1111-1111-000000000003', 'shipped',          'inventory', 'high',   '88888888-0000-0000-0000-000000000002', '99999999-0000-0000-0000-000000000001', '99999999-0000-0000-0000-000000000002', 'Running low on bagnet', now() - interval '4 days'),
  ('aaaaaaaa-0000-0000-0000-000000000004', 'ORD-DEMO-0004', '55555555-0000-0000-0000-000000000001', '11111111-1111-1111-1111-000000000003', 'approved',         'inventory', 'normal', '88888888-0000-0000-0000-000000000001', '99999999-0000-0000-0000-000000000001', '99999999-0000-0000-0000-000000000001', null, now() - interval '2 days'),
  ('aaaaaaaa-0000-0000-0000-000000000005', 'ORD-DEMO-0005', '55555555-0000-0000-0000-000000000001', '11111111-1111-1111-1111-000000000003', 'pending_approval', 'inventory', 'urgent', '88888888-0000-0000-0000-000000000001', '99999999-0000-0000-0000-000000000001', '99999999-0000-0000-0000-000000000001', 'Fiesta weekend, need before Friday', now() - interval '6 hours'),
  ('aaaaaaaa-0000-0000-0000-000000000006', 'ORD-DEMO-0006', '55555555-0000-0000-0000-000000000002', '11111111-1111-1111-1111-000000000003', 'pending_approval', 'marketing', 'low',    '88888888-0000-0000-0000-000000000002', '99999999-0000-0000-0000-000000000001', '99999999-0000-0000-0000-000000000002', 'New season menu boards', now() - interval '1 day'),
  ('aaaaaaaa-0000-0000-0000-000000000007', 'ORD-DEMO-0007', '55555555-0000-0000-0000-000000000003', '11111111-1111-1111-1111-000000000004', 'pending_approval', 'inventory', 'normal', '88888888-0000-0000-0000-000000000003', '99999999-0000-0000-0000-000000000003', '99999999-0000-0000-0000-000000000003', null, now() - interval '3 hours'),
  ('aaaaaaaa-0000-0000-0000-000000000008', 'ORD-DEMO-0008', '55555555-0000-0000-0000-000000000003', '11111111-1111-1111-1111-000000000004', 'processing',       'inventory', 'normal', '88888888-0000-0000-0000-000000000003', '99999999-0000-0000-0000-000000000003', '99999999-0000-0000-0000-000000000003', null, now() - interval '3 days'),
  ('aaaaaaaa-0000-0000-0000-000000000009', 'ORD-DEMO-0009', '55555555-0000-0000-0000-000000000003', '11111111-1111-1111-1111-000000000004', 'rejected',         'equipment', 'normal', '88888888-0000-0000-0000-000000000003', '99999999-0000-0000-0000-000000000003', '99999999-0000-0000-0000-000000000003', 'Extra baking trays', now() - interval '12 days'),
  ('aaaaaaaa-0000-0000-0000-000000000010', 'ORD-DEMO-0010', '55555555-0000-0000-0000-000000000004', '11111111-1111-1111-1111-000000000005', 'delivered',        'inventory', 'normal', null, null, null, null, now() - interval '18 days'),
  ('aaaaaaaa-0000-0000-0000-000000000011', 'ORD-DEMO-0011', '55555555-0000-0000-0000-000000000004', '11111111-1111-1111-1111-000000000005', 'pending_approval', 'inventory', 'high',   null, null, null, 'Out of monggo filling', now() - interval '20 hours'),
  ('aaaaaaaa-0000-0000-0000-000000000012', 'ORD-DEMO-0012', '55555555-0000-0000-0000-000000000004', '11111111-1111-1111-1111-000000000005', 'cancelled',        'inventory', 'low',    null, null, null, 'Duplicate order', now() - interval '9 days');

insert into public.order_items (order_id, product_id, quantity, unit_price)
select o.id, p.id, q, p.price
from (values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'PB-BAK-001', 20), ('aaaaaaaa-0000-0000-0000-000000000001', 'PB-BAK-002', 10), ('aaaaaaaa-0000-0000-0000-000000000001', 'PB-BAK-004', 4),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'PB-BAK-001', 25), ('aaaaaaaa-0000-0000-0000-000000000002', 'GEN-PKG-002', 2),
  ('aaaaaaaa-0000-0000-0000-000000000003', 'KP-FRZ-001', 12), ('aaaaaaaa-0000-0000-0000-000000000003', 'KP-FRZ-002', 6), ('aaaaaaaa-0000-0000-0000-000000000003', 'KP-DRY-002', 4),
  ('aaaaaaaa-0000-0000-0000-000000000004', 'PB-BAK-003', 10), ('aaaaaaaa-0000-0000-0000-000000000004', 'PB-BAK-005', 6),
  ('aaaaaaaa-0000-0000-0000-000000000005', 'PB-BAK-001', 30), ('aaaaaaaa-0000-0000-0000-000000000005', 'PB-BAK-002', 15), ('aaaaaaaa-0000-0000-0000-000000000005', 'GEN-DRY-001', 3),
  ('aaaaaaaa-0000-0000-0000-000000000006', 'GEN-MKT-001', 1),
  ('aaaaaaaa-0000-0000-0000-000000000007', 'PB-BAK-001', 15), ('aaaaaaaa-0000-0000-0000-000000000007', 'PB-BAK-004', 3),
  ('aaaaaaaa-0000-0000-0000-000000000008', 'PB-BAK-002', 12), ('aaaaaaaa-0000-0000-0000-000000000008', 'GEN-PKG-002', 1),
  ('aaaaaaaa-0000-0000-0000-000000000009', 'PB-EQP-001', 2),
  ('aaaaaaaa-0000-0000-0000-000000000010', 'PB-PKG-001', 8), ('aaaaaaaa-0000-0000-0000-000000000010', 'PB-BAK-002', 10),
  ('aaaaaaaa-0000-0000-0000-000000000011', 'PB-BAK-002', 20), ('aaaaaaaa-0000-0000-0000-000000000011', 'GEN-DRY-001', 2),
  ('aaaaaaaa-0000-0000-0000-000000000012', 'PB-PKG-001', 4)
) as v(order_id, sku, q)
join public.orders o on o.id = v.order_id::uuid
join public.products p on p.sku = v.sku;

-- Totals: 12% VAT, free shipping over PHP 5,000 (same rule as src/api/ordersNew.ts)
update public.orders o set subtotal = t.sub, tax_amount = round(t.sub * 0.12, 2),
       shipping_amount = case when t.sub > 5000 then 0 else 200 end,
       total_amount = t.sub + round(t.sub * 0.12, 2) + case when t.sub > 5000 then 0 else 200 end,
       updated_at = o.created_at
from (select order_id, sum(line_total) sub from public.order_items group by order_id) t
where t.order_id = o.id;

update public.orders set approved_by = '11111111-1111-1111-1111-000000000001', approved_at = created_at + interval '5 hours',
       approval_comments = 'Approved'
 where status in ('approved','processing','shipped','delivered');
update public.orders set rejection_reason = 'Branch received a replacement tray set last month. Please send photos of the damaged trays and we will review.',
       approval_comments = 'Please send photos first'
 where status = 'rejected';
update public.orders set carrier = 'LBC Express', tracking_number = 'LBC' || substr(md5(id::text), 1, 10), shipping_method = 'standard',
       shipped_date = created_at + interval '1 day', estimated_delivery_date = (created_at + interval '4 days')::date
 where status in ('shipped','delivered');
update public.orders set delivered_date = created_at + interval '3 days' where status = 'delivered';

insert into public.order_status_history (order_id, previous_status, new_status, changed_by, notes, created_at)
select id, 'draft', 'pending_approval', created_by, 'Order submitted', created_at from public.orders where status <> 'draft'
union all
select id, 'pending_approval', case when status = 'rejected' then 'rejected' when status = 'cancelled' then 'cancelled' else 'approved' end,
       case when status = 'cancelled' then created_by else '11111111-1111-1111-1111-000000000001'::uuid end,
       coalesce(approval_comments, 'Cancelled by branch'), created_at + interval '5 hours'
from public.orders where status not in ('draft','pending_approval')
union all
select id, 'approved', 'shipped', '11111111-1111-1111-1111-000000000002', 'Dispatched from commissary', shipped_date
from public.orders where status in ('shipped','delivered')
union all
select id, 'shipped', 'delivered', '11111111-1111-1111-1111-000000000002', 'Received by branch', delivered_date
from public.orders where status = 'delivered';

insert into public.order_approvals (order_id, approver_id, approval_level, action, comments, created_at)
select id, '11111111-1111-1111-1111-000000000001', 1, case when status = 'rejected' then 'rejected' else 'approved' end,
       approval_comments, created_at + interval '5 hours'
from public.orders where status in ('approved','processing','shipped','delivered','rejected');

insert into public.shipments (shipment_number, order_id, carrier, tracking_number, status, estimated_delivery, actual_delivery, shipping_address)
select 'SHP-DEMO-' || right(order_number, 4), id, carrier, tracking_number,
       case when status = 'delivered' then 'delivered' else 'in_transit' end,
       estimated_delivery_date, delivered_date,
       coalesce((select to_jsonb(a) - 'user_id' from public.addresses a where a.id = o.shipping_address_id), '{}'::jsonb)
from public.orders o where status in ('shipped','delivered');

-- -----------------------------------------------------------------------------
-- Internal billing statements & payments for approved orders
-- -----------------------------------------------------------------------------
insert into public.invoices (invoice_number, order_id, location_id, customer_id, invoice_date, due_date, status,
                             subtotal, tax_amount, shipping_amount, total_amount, paid_date,
                             notes)
select 'BILL-DEMO-' || right(o.order_number, 4), o.id, o.franchise_location_id, o.created_by, o.approved_at, o.approved_at + interval '30 days',
       case when o.status = 'delivered' then 'paid' when o.approved_at < now() - interval '3 days' then 'sent' else 'draft' end,
       o.subtotal, o.tax_amount, o.shipping_amount, o.total_amount,
       case when o.status = 'delivered' then o.delivered_date + interval '2 days' end,
       'Internal billing document - for franchisor/franchisee reconciliation. Not a BIR Official Receipt or Sales Invoice.'
from public.orders o where o.status in ('approved','processing','shipped','delivered');

insert into public.invoice_line_items (invoice_id, product_id, description, quantity, unit_price)
select i.id, oi.product_id, p.name, oi.quantity, oi.unit_price
from public.invoices i join public.order_items oi on oi.order_id = i.order_id join public.products p on p.id = oi.product_id;

insert into public.payments (invoice_id, amount, payment_date, payment_method, payment_reference, status, processed_by)
select id, total_amount, paid_date, 'bank_transfer', 'BDO-REF-' || substr(md5(id::text), 1, 8), 'completed', '11111111-1111-1111-1111-000000000002'
from public.invoices where status = 'paid';

-- -----------------------------------------------------------------------------
-- Franchise applications in different review stages
-- -----------------------------------------------------------------------------
insert into public.franchise_applications (id, franchise_id, package_id, applicant_id, applicant_name, status, overall_status,
                                           application_data, initial_payment_amount, notes, submitted_at, workflow_started_at,
                                           reviewed_by, reviewed_at, approved_by, approved_at, rejection_reason) values
  ('bbbbbbbb-0000-0000-0000-000000000001', '33333333-0000-0000-0000-000000000002', '44444444-0000-0000-0000-000000000003',
   '11111111-1111-1111-1111-000000000006', 'Pedro Garcia', 'under_review', 'in_review',
   '{"personal_info":{"full_name":"Pedro Garcia","email":"applicant@demo.com","phone":"+63 917 000 0006"},"preferred_location":"Iloilo City","investment_capacity":1500000,"experience":"5 years managing a carinderia"}',
   1200000, 'Strong F&B background', now() - interval '6 days', now() - interval '5 days', null, null, null, null, null),
  ('bbbbbbbb-0000-0000-0000-000000000002', '33333333-0000-0000-0000-000000000001', '44444444-0000-0000-0000-000000000001',
   '11111111-1111-1111-1111-000000000006', 'Pedro Garcia', 'pending', 'pending',
   '{"personal_info":{"full_name":"Pedro Garcia","email":"applicant@demo.com","phone":"+63 917 000 0006"},"preferred_location":"Bacolod City","investment_capacity":400000}',
   250000, null, now() - interval '1 day', null, null, null, null, null, null),
  ('bbbbbbbb-0000-0000-0000-000000000003', '33333333-0000-0000-0000-000000000001', '44444444-0000-0000-0000-000000000002',
   '11111111-1111-1111-1111-000000000004', 'Juan Dela Cruz', 'approved', 'approved',
   '{"personal_info":{"full_name":"Juan Dela Cruz","email":"juan@demo.com"},"preferred_location":"Angeles City"}',
   400000, 'Opened as PB-ANG-01', now() - interval '330 days', now() - interval '328 days',
   '11111111-1111-1111-1111-000000000001', now() - interval '320 days', '11111111-1111-1111-1111-000000000001', now() - interval '320 days', null),
  ('bbbbbbbb-0000-0000-0000-000000000004', '33333333-0000-0000-0000-000000000002', '44444444-0000-0000-0000-000000000004',
   '11111111-1111-1111-1111-000000000005', 'Ana Reyes', 'rejected', 'rejected',
   '{"personal_info":{"full_name":"Ana Reyes","email":"ana@demo.com"},"preferred_location":"Marikina City"}',
   600000, 'Territory overlaps existing branch', now() - interval '60 days', now() - interval '59 days',
   '11111111-1111-1111-1111-000000000002', now() - interval '50 days', null, null,
   'Requested territory overlaps an existing branch. Happy to review an alternative location.');

insert into public.approval_workflow (application_id, tier_level, tier_name, status, assigned_to, approved_by, approved_at, comments) values
  ('bbbbbbbb-0000-0000-0000-000000000001', 1, 'Initial screening', 'approved', '11111111-1111-1111-1111-000000000002', '11111111-1111-1111-1111-000000000002', now() - interval '4 days', 'Documents complete'),
  ('bbbbbbbb-0000-0000-0000-000000000001', 2, 'Financial review',  'pending',  '11111111-1111-1111-1111-000000000001', null, null, null),
  ('bbbbbbbb-0000-0000-0000-000000000001', 3, 'Final approval',    'pending',  '11111111-1111-1111-1111-000000000001', null, null, null),
  ('bbbbbbbb-0000-0000-0000-000000000002', 1, 'Initial screening', 'pending',  '11111111-1111-1111-1111-000000000002', null, null, null);

insert into public.approval_history (application_id, tier_level, action, performed_by, comments, created_at) values
  ('bbbbbbbb-0000-0000-0000-000000000001', 1, 'approved', '11111111-1111-1111-1111-000000000002', 'Documents complete', now() - interval '4 days'),
  ('bbbbbbbb-0000-0000-0000-000000000004', 1, 'rejected', '11111111-1111-1111-1111-000000000002', 'Territory overlap', now() - interval '50 days');

-- -----------------------------------------------------------------------------
-- Suppliers (head office only)
-- -----------------------------------------------------------------------------
insert into public.suppliers (id, organization_id, name, code, supplier_type, status, contact_name, contact_email, contact_phone, address, payment_terms, lead_time_days) values
  ('cccccccc-0000-0000-0000-000000000001', '22222222-0000-0000-0000-000000000001', 'Northern Meat Processors', 'SUP-NMP', 'manufacturer', 'active', 'Liza Tan',   'sales@nmp.demo',    '+63 2 8000 2001', 'Valenzuela City', 'Net 30', 5),
  ('cccccccc-0000-0000-0000-000000000002', '22222222-0000-0000-0000-000000000001', 'Golden Wheat Flour Mills', 'SUP-GWF', 'manufacturer', 'active', 'Mark Lim',   'orders@gwf.demo',   '+63 46 800 2002', 'General Trias',     'Net 15', 7),
  ('cccccccc-0000-0000-0000-000000000003', '22222222-0000-0000-0000-000000000001', 'PackRight Packaging',     'SUP-PRP', 'manufacturer', 'active', 'Joy Cruz',   'hello@packright.demo','+63 2 8000 2003', 'Pasig City',      'Net 30', 10);

insert into public.supplier_products (supplier_id, product_id, supplier_sku, unit_cost, minimum_order_quantity, lead_time_days, priority_rank)
select case when p.category = 'Baking Supplies' then 'cccccccc-0000-0000-0000-000000000002'::uuid
            when p.category in ('Packaging','Marketing') then 'cccccccc-0000-0000-0000-000000000003'::uuid
            else 'cccccccc-0000-0000-0000-000000000001'::uuid end,
       p.id, 'S-' || p.sku, round(p.cost * 0.9, 2), 10, 7, 1
from public.products p where p.category <> 'Equipment';

insert into public.supplier_contracts (supplier_id, contract_number, start_date, end_date, status, terms)
select id, 'CTR-' || code || '-2026', date_trunc('year', current_date)::date, (date_trunc('year', current_date) + interval '1 year - 1 day')::date,
       'active', 'Annual supply agreement, quarterly price review' from public.suppliers;

insert into public.supplier_performance (supplier_id, period_start, period_end, overall_rating, on_time_delivery_rate, quality_rating) values
  ('cccccccc-0000-0000-0000-000000000001', current_date - 90, current_date, 4.60, 96.50, 4.70),
  ('cccccccc-0000-0000-0000-000000000002', current_date - 90, current_date, 4.20, 88.00, 4.80),
  ('cccccccc-0000-0000-0000-000000000003', current_date - 90, current_date, 3.90, 82.50, 4.10);

insert into public.purchase_orders (po_number, organization_id, supplier_id, status, total_amount, order_date, expected_delivery_date, notes) values
  ('PO-DEMO-0001', '22222222-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000001', 'received', 185000, current_date - 20, current_date - 15, 'Monthly sisig and bagnet stock'),
  ('PO-DEMO-0002', '22222222-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000002', 'sent',      96000, current_date - 3,  current_date + 4,  'Flour and premix Q4'),
  ('PO-DEMO-0003', '22222222-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000003', 'draft',     42000, current_date,      current_date + 10, 'Holiday packaging');

-- -----------------------------------------------------------------------------
-- Notifications, preferences, cart, reorder templates, marketing files
-- -----------------------------------------------------------------------------
insert into public.notifications (recipient_id, sender_id, type, title, message, related_order_id, action_url, priority, is_read, created_at) values
  ('11111111-1111-1111-1111-000000000001', '11111111-1111-1111-1111-000000000003', 'order_created', 'New order needs review', 'Pidol''s Bakeshop - Dasmariñas submitted ORD-DEMO-0005 (urgent).', 'aaaaaaaa-0000-0000-0000-000000000005', '/order-approvals', 'urgent', false, now() - interval '6 hours'),
  ('11111111-1111-1111-1111-000000000001', '11111111-1111-1111-1111-000000000004', 'order_created', 'New order needs review', 'Pidol''s Bakeshop - Angeles submitted ORD-DEMO-0007.', 'aaaaaaaa-0000-0000-0000-000000000007', '/order-approvals', 'medium', false, now() - interval '3 hours'),
  ('11111111-1111-1111-1111-000000000001', '11111111-1111-1111-1111-000000000005', 'order_created', 'New order needs review', 'Pidol''s Bakeshop - Sto. Tomas submitted ORD-DEMO-0011.', 'aaaaaaaa-0000-0000-0000-000000000011', '/order-approvals', 'high', false, now() - interval '20 hours'),
  ('11111111-1111-1111-1111-000000000001', null, 'system_announcement', 'New franchise application', 'Pedro Garcia applied for Pidol''s Bakeshop (Bakeshop Kiosk).', null, '/franchisor-dashboard', 'medium', true, now() - interval '1 day'),
  ('11111111-1111-1111-1111-000000000003', '11111111-1111-1111-1111-000000000001', 'order_shipped', 'Your order is on the way', 'ORD-DEMO-0003 was shipped via LBC Express.', 'aaaaaaaa-0000-0000-0000-000000000003', '/orders', 'medium', false, now() - interval '3 days'),
  ('11111111-1111-1111-1111-000000000003', '11111111-1111-1111-1111-000000000001', 'order_approved', 'Order approved', 'ORD-DEMO-0004 was approved by head office.', 'aaaaaaaa-0000-0000-0000-000000000004', '/orders', 'medium', false, now() - interval '2 days'),
  ('11111111-1111-1111-1111-000000000003', null, 'low_stock_alert', 'Some items are running low', 'A few products at Pidol''s Bakeshop - Dasmariñas are below reorder level. Please review your stock.', null, '/franchisee/inventory-order', 'high', false, now() - interval '1 day'),
  ('11111111-1111-1111-1111-000000000003', null, 'system_announcement', 'Holiday schedule', 'The commissary will be closed Dec 24-25. Please place holiday orders by Dec 20.', null, null, 'low', true, now() - interval '5 days'),
  ('11111111-1111-1111-1111-000000000004', '11111111-1111-1111-1111-000000000001', 'order_rejected', 'Order needs changes', 'ORD-DEMO-0009 needs changes: please send photos of the damaged trays.', 'aaaaaaaa-0000-0000-0000-000000000009', '/orders', 'medium', false, now() - interval '11 days');

insert into public.user_notification_preferences (user_id)
select id from public.user_profiles;

insert into public.shopping_cart (user_id, product_id, quantity)
select '11111111-1111-1111-1111-000000000003', id, q
from (values ('PB-BAK-001', 10), ('PB-BAK-005', 4)) v(sku, q) join public.products p on p.sku = v.sku;

insert into public.reorder_templates (user_id, name, description, template_data, is_favorite, last_used_at)
select '11111111-1111-1111-1111-000000000003', 'Weekly pandesal restock', 'Standard weekly order for the Dasmariñas bakeshop',
       jsonb_agg(jsonb_build_object('product_id', p.id, 'quantity', v.q)), true, now() - interval '7 days'
from (values ('PB-BAK-001', 20), ('PB-BAK-002', 10), ('PB-BAK-004', 4)) v(sku, q) join public.products p on p.sku = v.sku;

insert into public.file_storage (filename, original_filename, file_path, file_size, mime_type, category, description, is_public, uploaded_by, franchise_id) values
  ('pidols-bakeshop-menu-2026.pdf', 'Pidol''s Bakeshop Menu 2026.pdf', 'marketing/pidols-bakeshop/menu-2026.pdf', 2457600, 'application/pdf', 'marketing', 'Current menu artwork', true, '11111111-1111-1111-1111-000000000001', '33333333-0000-0000-0000-000000000001'),
  ('krispy-papi-halo-halo-poster.png', 'Halo-Halo Season Poster.png', 'marketing/krispy-papi/halo-halo-poster.png', 1843200, 'image/png', 'marketing', 'Halo-halo season poster (A2)', true, '11111111-1111-1111-1111-000000000001', '33333333-0000-0000-0000-000000000002'),
  ('brand-guidelines.pdf', 'Brand Guidelines.pdf', 'marketing/brand-guidelines.pdf', 5242880, 'application/pdf', 'brand', 'Logo usage and colors for all brands', true, '11111111-1111-1111-1111-000000000001', null),
  ('ops-manual-v3.pdf', 'Operations Manual v3.pdf', 'operations/ops-manual-v3.pdf', 8388608, 'application/pdf', 'operations', 'Standard operating procedures', true, '11111111-1111-1111-1111-000000000001', null);

-- Seeded audit rows have no auth user; attribute them to the admin for clarity
update public.transaction_history set changed_by = '11111111-1111-1111-1111-000000000002' where changed_by is null;
