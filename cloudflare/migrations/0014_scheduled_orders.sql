ALTER TABLE orders ADD COLUMN scheduled_date TEXT;          -- 'AAAA-MM-DD' em Brasília; NULL = o quanto antes
ALTER TABLE orders ADD COLUMN scheduled_slot TEXT;          -- id da faixa, ex.: '09-12'
ALTER TABLE orders ADD COLUMN calendar_event_id TEXT;       -- só etapa 9
ALTER TABLE orders ADD COLUMN calendar_sync_error TEXT;     -- só etapa 9
CREATE INDEX orders_unit_schedule ON orders(unit_id, scheduled_date, scheduled_slot, status);

ALTER TABLE products ADD COLUMN made_to_order INTEGER NOT NULL DEFAULT 0;
ALTER TABLE products ADD COLUMN lead_time_hours INTEGER;    -- NULL = usa a antecedência da loja

ALTER TABLE units ADD COLUMN schedule_config TEXT NOT NULL DEFAULT '{}';
