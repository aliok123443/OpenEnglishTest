INSERT OR IGNORE INTO books (name) VALUES ('Open English');
INSERT OR IGNORE INTO page_ranges (book_id, page_start, page_end)
VALUES ((SELECT id FROM books WHERE name = 'Open English'), 47, 48);
INSERT OR IGNORE INTO page_ranges (book_id, page_start, page_end)
VALUES ((SELECT id FROM books WHERE name = 'Open English'), 49, 50);
INSERT OR IGNORE INTO page_ranges (book_id, page_start, page_end)
VALUES ((SELECT id FROM books WHERE name = 'Open English'), 51, 52);
INSERT OR IGNORE INTO words (english, russian, kazakh, page_start, page_end, book_id) VALUES
('habitat', 'среда обитания', 'мекендеу ортасы', 47, 47, (SELECT id FROM books WHERE name = 'Open English')),
('wildlife', 'дикая природа', 'жабайы табиғат', 47, 47, (SELECT id FROM books WHERE name = 'Open English')),
('valley', 'долина', 'алқап', 48, 48, (SELECT id FROM books WHERE name = 'Open English')),
('slope', 'склон', 'еңіс', 48, 48, (SELECT id FROM books WHERE name = 'Open English')),
('oak', 'дуб', 'емен', 48, 48, (SELECT id FROM books WHERE name = 'Open English'));
INSERT OR IGNORE INTO words (english, russian, kazakh, page_start, page_end, book_id) VALUES
('stream', 'ручей', 'бұлақ', 49, 49, (SELECT id FROM books WHERE name = 'Open English')),
('meadow', 'луг', 'шалғын', 50, 50, (SELECT id FROM books WHERE name = 'Open English'));
INSERT OR IGNORE INTO words (english, russian, kazakh, page_start, page_end, book_id) VALUES
('cliff', 'утёс', 'жартас', 51, 51, (SELECT id FROM books WHERE name = 'Open English')),
('shore', 'берег', 'жаға', 52, 52, (SELECT id FROM books WHERE name = 'Open English'));
