# Customization

The site is a starting point for an under-construction page. Its current name, links, and contact details are examples to review for each website.

## Homepage and branding

- Edit `web/index.html` to update the page title, heading, name, description, footer links, and copyright display.
- If you change a headline word, also change its matching `data-text` attribute and update the expectations in `tests/system/coming-soon.spec.js`.
- Edit `web/design/coming-soon.css` for colors, typography, and glitch effects. Keep the headline readable and retain reduced-motion and forced-colors support.
- Replace `web/assets/Construct.png` with an appropriate icon, or update its references in each HTML page.
- The clock in `web/effects/local-clock.js` shows the visitor's local date and time. It is independent of a website release date.

## EULA and FAQ

The existing EULA explains the license for this template, and the FAQ helps visitors understand common licensing questions. Review [LICENSE](../LICENSE), `web/docs/EULA/EULA.html`, and `web/docs/FAQ/FAQ.html` together so the displayed pages stay consistent with the actual terms. Preserve the original license and required attribution when reusing the template.

Run the site and use the footer links to inspect both pages. Their styles are in `web/docs/EULA/design/style.css` and `web/docs/FAQ/design/style.css`; edit the questions and answers in the FAQ HTML as needed for the site.

## Dino game and additional pages

The game page, styling, and logic are in `web/games/dino/`. If adding another HTML page, place it under `web/`, register it in `build.rolldownOptions.input` in `vite.config.js`, and update the route and browser tests. Run the checks in [Testing](./TESTING.md) after customization.
