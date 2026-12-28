-- =====================================================================
-- 11_profiles.sql : a short description for every company and port
--
-- Safe to run again on a database that already holds data: the procedure adds
-- a column only if it is missing, and a text only where none is stored yet.
-- Used by "npm run setup" (new database) and "npm run update" (existing one).
-- =====================================================================
USE vcms;

DROP PROCEDURE IF EXISTS sp_add_description;
DELIMITER $$
CREATE PROCEDURE sp_add_description(IN p_table VARCHAR(64))
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS
                   WHERE TABLE_SCHEMA = 'vcms' AND TABLE_NAME = p_table
                     AND COLUMN_NAME = 'description') THEN
        SET @ddl = CONCAT('ALTER TABLE `', p_table, '` ADD COLUMN description VARCHAR(600) NULL');
        PREPARE stmt FROM @ddl;
        EXECUTE stmt;
        DEALLOCATE PREPARE stmt;
    END IF;
END$$
DELIMITER ;

CALL sp_add_description('company');
CALL sp_add_description('port');
DROP PROCEDURE sp_add_description;

-- All companies are invented, and so are their descriptions.
UPDATE company c
JOIN (SELECT 'Meridian Apex Holdings' AS name, 'An investment holding company in Malta. It runs no ships under its own name. Its money reaches them through five smaller companies in other countries, which makes the real owner hard to see.' AS text
      UNION ALL SELECT 'Blue Lagoon Trading Ltd', 'A trading company on paper, registered in Panama. It appears as operator of a tanker and owner of a refrigerated cargo ship, and it owns a further company in Liberia.'
      UNION ALL SELECT 'Palm Shore Maritime Inc', 'A company in the Marshall Islands with a mailbox address. It operates one old tanker and owns the company that holds the title to it.'
      UNION ALL SELECT 'Crescent Tide Shipping SA', 'Founded in Liberia only months before it bought its single tanker, MT Gulf Horizon. It has no other known business.'
      UNION ALL SELECT 'Sandbar Marine Ltd', 'A one-ship company in Liberia. It was founded weeks before it became the owner of the tanker MT Desert Pearl.'
      UNION ALL SELECT 'Northern Star Nominees', 'Holds fishing vessels in the name of others. Nominee companies like this one are often used to keep the real owner out of the public register.'
      UNION ALL SELECT 'Indus Maritime Group', 'One of the oldest private shipping groups of Karachi. It manages cargo and container ships through two daughter companies and is open about what it owns.'
      UNION ALL SELECT 'Indus Container Lines', 'Runs a regular container service between Karachi, the Gulf and South Asia. It belongs to the Indus Maritime Group.'
      UNION ALL SELECT 'Karachi Coastal Services', 'Provides tugs and coastal cargo transport around Karachi and Port Qasim. It belongs to the Indus Maritime Group.'
      UNION ALL SELECT 'Al Bahr Group', 'A family group from the United Arab Emirates with business in tankers and passenger ferries.'
      UNION ALL SELECT 'Al Bahr Tankers LLC', 'Transports crude oil and refined products from the Gulf. In the last years it has sold two of its older tankers.'
      UNION ALL SELECT 'Makran Fisheries Cooperative', 'A cooperative of fishing families on the Makran coast of Pakistan. Members share boats, cold storage and the income from the catch.'
      UNION ALL SELECT 'Serendib Ocean Foods', 'Catches and processes tuna in Sri Lanka for supermarkets abroad. It runs its own fishing vessel.'
      UNION ALL SELECT 'Straits Bulk Partners', 'Moves grain, coal and ore in bulk between Asia and Africa. The company is managed from Singapore.'
      UNION ALL SELECT 'Dhow Coast Logistics', 'A freight company from Oman. It carries general cargo between the small ports of the Arabian Sea.'
      UNION ALL SELECT 'Arabian Marine Institute', 'A research institute in India. Its ship measures currents, water quality and fish stocks in the Arabian Sea.') AS d ON d.name = c.name
SET c.description = d.text
WHERE c.description IS NULL;

UPDATE port p
JOIN (SELECT 'Karachi' AS name, 'Pakistan''s oldest and busiest port. It lies in a natural harbour behind the Manora headland and handles containers, bulk cargo and oil.' AS text
      UNION ALL SELECT 'Port Qasim', 'A deep-sea port east of Karachi, built in the 1970s next to an industrial area. Ships reach it through a long channel in the Indus delta.'
      UNION ALL SELECT 'Gwadar', 'A deep-water port on the Makran coast, close to the entrance of the Gulf. It lies beside a hammerhead-shaped peninsula.'
      UNION ALL SELECT 'Muscat', 'The harbour of Oman''s capital, also known as Port Sultan Qaboos, lies in the bay of Mutrah between bare mountains. Today it mainly serves cruise ships.'
      UNION ALL SELECT 'Fujairah', 'The largest port of the United Arab Emirates outside the Strait of Hormuz, and one of the most important places in the world for ships to take on fuel.'
      UNION ALL SELECT 'Salalah', 'A large container port in the south of Oman, directly on the shipping route between Asia and Europe.'
      UNION ALL SELECT 'Duqm', 'A new port and dry dock halfway along the coast of Oman, built for ship repair, industry and storage.'
      UNION ALL SELECT 'Mumbai', 'A natural deep-water harbour on the west coast of India. With its neighbour across the bay it handles a large share of India''s sea trade.'
      UNION ALL SELECT 'Colombo', 'The biggest port of Sri Lanka and a hub where containers change from large ships to smaller ones for all of South Asia.'
      UNION ALL SELECT 'Male', 'The commercial harbour of the Maldives. Almost everything the islands need arrives here by sea.'
      UNION ALL SELECT 'Mombasa', 'The largest port of East Africa. It serves Kenya, Uganda, Rwanda and other countries inland.'
      UNION ALL SELECT 'Mormugao', 'A natural harbour in Goa, India, open since the 1880s. It is best known for shipping iron ore.') AS d ON d.name = p.name
SET p.description = d.text
WHERE p.description IS NULL;
