-- Fix swapped dress_8 / dress_9 / dress_10 image URLs for P#30, P#31, P#32
UPDATE dbo.product_images SET image_url = N'assets/products/dress_9_sapphire_ballgown.jpg' WHERE product_id = 30;
UPDATE dbo.product_images SET image_url = N'assets/products/dress_10_pearl_white_column.jpg' WHERE product_id = 31;
UPDATE dbo.product_images SET image_url = N'assets/products/dress_8_rose_gold_slip.jpg' WHERE product_id = 32;
GO
