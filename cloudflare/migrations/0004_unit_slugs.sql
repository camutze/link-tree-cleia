ALTER TABLE units ADD COLUMN slug TEXT NOT NULL DEFAULT '';

UPDATE units SET slug = 'hauer' WHERE id = 'hauer';
UPDATE units SET slug = 'agua-verde' WHERE id = 'agua-verde';

CREATE UNIQUE INDEX units_slug_unique ON units(slug);
