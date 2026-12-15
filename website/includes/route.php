<?php
declare(strict_types=1);

/**
 * De volgorde van de locaties komt altijd uit de starttijd in de video, net
 * als de tijdlijn op de site. sort_order wordt daarom niet meer met de hand
 * ingevuld: na elke wijziging zet renumber_locations() hem opnieuw (1, 2, 3 …).
 * Zo lopen de route op de kaart, de stippen en de tijdlijn altijd gelijk.
 */
function renumber_locations(): void
{
    $ids = q('SELECT id FROM locations ORDER BY video_start_sec, id')->fetchAll(PDO::FETCH_COLUMN);
    foreach ($ids as $index => $id) {
        q('UPDATE locations SET sort_order = ? WHERE id = ?', [$index + 1, (int)$id]);
    }
}
