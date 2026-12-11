ALTER TABLE units ADD COLUMN location_url TEXT NOT NULL DEFAULT '';
ALTER TABLE units ADD COLUMN instagram_url TEXT NOT NULL DEFAULT '';
ALTER TABLE units ADD COLUMN delivery99_url TEXT NOT NULL DEFAULT '';
ALTER TABLE units ADD COLUMN ifood_url TEXT NOT NULL DEFAULT '';
ALTER TABLE units ADD COLUMN yooga_url TEXT NOT NULL DEFAULT '';
ALTER TABLE units ADD COLUMN facebook_url TEXT NOT NULL DEFAULT '';

UPDATE units
SET location_url = 'https://maps.app.goo.gl/7yaiewKTDXM7eFkc6',
    instagram_url = 'https://www.instagram.com/labolaria.hauercuritiba?dmpr=MWlqNzN0djU5YjNxMA=='
WHERE id = 'hauer';

UPDATE units
SET yooga_url = 'https://saibamais.yooga.com.br/';
