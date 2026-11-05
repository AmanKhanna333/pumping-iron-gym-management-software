Festival greeting cards designed for the gym, one file per card, named by its slug.
The list of cards (which festival, which year) is app/src/data/cards.ts.
Each card is built into the website as /g/<slug>.jpg (the card), /g/<slug>-share.jpg
(a square copy for WhatsApp's picture preview) and the page /g/<slug>/.
To add a card: put the file here as <slug>.jpg (or .png), add a line to app/src/data/cards.ts,
then build and upload the website and the app.
