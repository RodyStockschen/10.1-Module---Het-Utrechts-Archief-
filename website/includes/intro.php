<?php
/**
 * Beginvenster dat bij elk bezoek midden op de pagina verschijnt, met twee keuzes:
 *   [ Uitleg ]  opent het venster "Zo werkt het" (help.php)
 *   [ ▶ Start ] start de film
 * Alles tussen header en footer is zolang wazig; de header en footer blijven scherp.
 * Werking: src/js/intro.js — opmaak: src/css/intro.css
 * Wordt alleen op de homepage geladen (zie index.php).
 *
 * Start met hidden: intro.js toont het venster met een genie-effect uit de ?-knop.
 * Werkt JavaScript niet, dan blijft het weg en is de site gewoon bruikbaar.
 */
?>
<div class="intro" data-intro role="dialog" aria-labelledby="intro-title" aria-describedby="intro-text" hidden>
    <!-- intro__holder blijft in het midden van het scherm staan bij het scrollen,
         maar niet verder dan het einde van <main>: zo komt het venster nooit over de footer -->
    <div class="intro__holder">
    <div class="intro__panel" tabindex="-1" data-intro-panel>
        <h2 class="intro__title" id="intro-title"><?= e(t('intro.title')) ?></h2>
        <p class="intro__text" id="intro-text"><?= e(t('intro.text')) ?></p>

        <div class="intro__buttons">
            <button class="intro__button intro__button--explain" type="button" data-intro-explain>
                <?= e(t('intro.explain')) ?>
            </button>
            <button class="intro__button intro__button--start" type="button" data-intro-start>
                <span aria-hidden="true">▶</span> <?= e(t('intro.start')) ?>
            </button>
        </div>
    </div>
    </div>
</div>
