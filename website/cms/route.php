<?php
/**
 * CMS "Route": alle locaties in één keer op de kaart verslepen en hun tijden
 * in de video aanpassen. De nummers en de rode lijn volgen altijd de starttijd,
 * dus precies de volgorde van de tijdlijn op de site.
 * Werking op de kaart: src/js/route-editor.js — opmaak: src/css/cms.css
 */
require_once __DIR__ . '/../includes/bootstrap.php';
require_login();

$errors = [];

$locations = q(
    "SELECT l.id, l.video_start_sec, l.video_end_sec, l.map_x_pct, l.map_y_pct, i.name
     FROM locations l
     LEFT JOIN location_i18n i ON i.location_id = l.id AND i.lang = 'nl'
     ORDER BY l.video_start_sec, l.id"
)->fetchAll();

// Wat in de velden staat: tijden als m:ss. Na een foutmelding laten we staan
// wat de beheerder zelf had ingevuld.
foreach ($locations as &$loc) {
    $loc['start_text'] = format_time((float)$loc['video_start_sec']);
    $loc['end_text']   = format_time((float)$loc['video_end_sec']);
    $loc['name']       = (string)($loc['name'] ?? ('Locatie ' . $loc['id']));
}
unset($loc);

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf();
    $sent = $_POST['loc'] ?? [];
    if (!is_array($sent)) $sent = [];

    // Alleen locaties die echt bestaan; alles wat er verder wordt meegestuurd negeren we.
    $updates = [];
    foreach ($locations as &$loc) {
        $input = $sent[$loc['id']] ?? null;
        if (!is_array($input)) continue;

        $loc['start_text'] = trim((string)($input['start'] ?? ''));
        $loc['end_text']   = trim((string)($input['end'] ?? ''));
        $loc['map_x_pct']  = max(0, min(100, (float)($input['x'] ?? $loc['map_x_pct'])));
        $loc['map_y_pct']  = max(0, min(100, (float)($input['y'] ?? $loc['map_y_pct'])));

        $start = parse_time($loc['start_text']);
        $end   = parse_time($loc['end_text']);
        if ($start === null) $errors[] = "Starttijd van '{$loc['name']}' klopt niet: gebruik minuten:seconden, bijv. 1:45.";
        if ($end === null)   $errors[] = "Eindtijd van '{$loc['name']}' klopt niet: gebruik minuten:seconden, bijv. 2:10.";
        if ($start !== null && $end !== null && $end <= $start) $errors[] = "Bij '{$loc['name']}' moet de eindtijd na de starttijd liggen.";

        $updates[] = [
            'id' => (int)$loc['id'], 'name' => $loc['name'],
            'start' => $start ?? 0, 'end' => $end ?? 0,
            'x' => $loc['map_x_pct'], 'y' => $loc['map_y_pct'],
        ];
    }
    unset($loc);

    // Twee plekken tegelijk in beeld kan niet: op de tijdlijn krijgt elke plek
    // zijn eigen stuk. Daarom mag een plek pas beginnen als de vorige klaar is.
    if (!$errors) {
        usort($updates, fn($a, $b) => $a['start'] <=> $b['start']);
        for ($i = 1; $i < count($updates); $i++) {
            $prev = $updates[$i - 1];
            $cur  = $updates[$i];
            if ($cur['start'] < $prev['end']) {
                $errors[] = "'{$cur['name']}' begint (" . format_time($cur['start']) . ") voordat '{$prev['name']}' is afgelopen (" . format_time($prev['end']) . ').';
            }
        }
    }

    if (!$errors) {
        try {
            db()->beginTransaction();
            foreach ($updates as $u) {
                q('UPDATE locations SET video_start_sec = ?, video_end_sec = ?, map_x_pct = ?, map_y_pct = ? WHERE id = ?',
                    [$u['start'], $u['end'], $u['x'], $u['y'], $u['id']]);
            }
            renumber_locations(); // volgorde = starttijd (includes/route.php)
            db()->commit();
            $_SESSION['flash_success'] = 'Route opgeslagen.';
            header('Location: /cms/route.php');
            exit;
        } catch (Throwable $ex) {
            db()->rollBack();
            $errors[] = 'Opslaan mislukt: ' . $ex->getMessage();
        }
    }
}

$page_title = 'Route';
require __DIR__ . '/_layout.php';
?>

<div class="cms-card">
    <h1>Route op de kaart</h1>
    <p>
        Hier pas je alle locaties in één keer aan. <strong>Sleep een stip</strong> naar de juiste plek
        op de kaart en vul in de tabel de <strong>start- en eindtijd</strong> in de video in.
        De nummers en de rode lijn volgen altijd de starttijden: dat is ook de volgorde van de
        tijdlijn en de route die de boot op de minikaart vaart. Klik daarna op <strong>Opslaan</strong>.
    </p>

    <?php if ($errors): ?>
        <div class="cms-alert">
            <?php foreach ($errors as $error): ?>
                <div><?= e($error) ?></div>
            <?php endforeach; ?>
        </div>
    <?php endif; ?>

    <?php if (!$locations): ?>
        <p><em>Nog geen locaties. <a href="/cms/locatie-form.php">Voeg er eerst één toe.</a></em></p>
    <?php else: ?>
    <form method="post" class="route-editor" data-route-editor>
        <?= csrf_field() ?>

        <div class="map-picker">
            <div class="map-picker__toolbar">
                <button type="button" class="cms-button cms-button--ghost" data-route-in>+ Inzoomen</button>
                <button type="button" class="cms-button cms-button--ghost" data-route-out>− Uitzoomen</button>
                <button type="button" class="cms-button cms-button--ghost" data-route-fit>↺ Hele route</button>
                <span class="map-picker__coords" data-route-coords>Sleep een stip om hem te verplaatsen</span>
            </div>

            <div class="map-picker__viewport route-editor__viewport" data-route-viewport>
                <div class="map-picker__stage" data-route-stage>
                    <img class="map-picker__image" data-route-image
                         src="/assets/img/plattegrond-utrecht-1929-full.jpg?v=2"
                         alt="Plattegrond van Utrecht 1929" draggable="false">
                    <svg class="route-editor__line" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                        <polyline data-route-line points="" vector-effect="non-scaling-stroke" />
                    </svg>
                    <?php foreach ($locations as $loc): ?>
                        <span class="route-editor__pin" data-route-pin="<?= (int)$loc['id'] ?>" title="<?= e($loc['name']) ?>">
                            <span class="route-editor__pin-nr" data-route-pin-nr></span>
                        </span>
                    <?php endforeach; ?>
                </div>
            </div>
            <p class="map-picker__hint">Scroll of gebruik de knoppen om te zoomen. Sleep de kaart om te verschuiven. Sleep een stip om een locatie te verplaatsen.</p>
        </div>

        <table class="cms-table route-editor__table">
            <thead>
                <tr>
                    <th>#</th>
                    <th>Locatie</th>
                    <th>Start (min:sec)</th>
                    <th>Eind (min:sec)</th>
                    <th></th>
                </tr>
            </thead>
            <tbody data-route-rows>
                <?php foreach ($locations as $loc): $id = (int)$loc['id']; ?>
                    <tr data-route-row="<?= $id ?>">
                        <td class="route-editor__nr" data-route-row-nr></td>
                        <td><?= e($loc['name']) ?></td>
                        <td><input type="text" name="loc[<?= $id ?>][start]" value="<?= e($loc['start_text']) ?>" inputmode="decimal" aria-label="Starttijd <?= e($loc['name']) ?>" data-route-start></td>
                        <td><input type="text" name="loc[<?= $id ?>][end]" value="<?= e($loc['end_text']) ?>" inputmode="decimal" aria-label="Eindtijd <?= e($loc['name']) ?>" data-route-end></td>
                        <td>
                            <a href="/cms/locatie-form.php?id=<?= $id ?>" class="cms-button cms-button--ghost">Teksten</a>
                            <input type="hidden" name="loc[<?= $id ?>][x]" value="<?= e((string)$loc['map_x_pct']) ?>" data-route-x>
                            <input type="hidden" name="loc[<?= $id ?>][y]" value="<?= e((string)$loc['map_y_pct']) ?>" data-route-y>
                        </td>
                    </tr>
                <?php endforeach; ?>
            </tbody>
        </table>

        <div class="cms-form__actions">
            <a href="/cms/locaties.php" class="cms-button cms-button--ghost">Terug</a>
            <button type="submit" class="cms-button">Opslaan</button>
        </div>
    </form>
    <?php endif; ?>
</div>

<?php require __DIR__ . '/_footer.php'; ?>
