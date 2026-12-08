# basketcase

A pocket-sized grocery guide for easy home-cooked meals while travelling.

## How it works

- `urls.txt` is the master list of product pages.
- `data/products.json` holds the details read from those pages (price, size, nutrition, ingredients, cooking info, image link).
- `data/config.json` holds the categories and the pound-to-forint rate.
- `images/` and `data/image-status.json` are filled in by the GitHub Action in `.github/workflows/fetch-images.yml`. If an image could not be saved, the site falls back to the store's own image link, then to a plain plate.
- `index.html`, `app.js`, `style.css` are the site. `sw.js` and `manifest.webmanifest` make it installable and let it work offline.

## Meals and categories

- **Meals view:** make titles (for example "Friday dinner") with optional subtitles ("Meat", "Sides"). Press and hold a card to drag it into a section, or tap the three dots on a card to move or copy it. The same product can sit in several sections. Products not placed anywhere wait in the Unsorted box at the top.
- **Categories view:** every product once, grouped by type.
- Sorting applies separately inside each section.
- The plan is saved in the browser on the device you use (key `basketcase:plan:v1`). Use Export plan / Import plan to back it up or move it.
- `vendor/Sortable.min.js` is SortableJS (MIT licence) for dragging.

## Adding products

Paste the product link into the chat with Claude. It reads the page, adds the entry to `data/products.json`, and adds the link to `urls.txt`.

## Notes

Prices come from copies of store pages, so each product shows when its price was last checked. Always check the pack for allergens.

## Saving the meal plan online

The plan (meal titles, subtitles, which products sit where) is saved on each device and, when you sign in, in Firebase (Firestore document `plans/main`). `firebase-sync.js` holds the web config (it is not secret). The access rules in `firestore.rules` must be pasted into the Firebase console (Firestore, Rules): anyone can read the plan, only the listed emails can write. Accounts are created by hand in Firebase (Authentication, Users).
