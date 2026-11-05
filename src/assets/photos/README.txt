Put the gym's photos here (jpg, png or webp), named exactly:

hero                  home page top ("Join the Iron Tribe"), wide
floor-strength        lower ground floor (home page)
floor-cardio          first floor (home page)
floor-terrace         terrace (home page)
floor-strength-gym    lower ground floor (The Gym page; uses floor-strength if missing)
floor-cardio-gym      first floor (The Gym page; uses floor-cardio if missing)
floor-terrace-gym     terrace (The Gym page; uses floor-terrace if missing)
coach                 Anil Singh (Coach page)
coach-home            "Meet your coach" on the home page (uses coach if missing)
gallery-1 ... gallery-6   The Gym page gallery (gallery-1 is the wide one)

Example: hero.jpg, floor-cardio.jpg, gallery-3.webp
Any size works. The build resizes and converts them.

Each box has a fixed shape: hero 4:3, coach and coach-home 4:5, floors 4:3, gallery-1 16:9,
gallery-2 to gallery-6 square. To make a new photo fit its box exactly, put the uncropped photo in
originals/<name>.jpg, set where to crop in tools/crop-photos.mjs, and run: node tools/crop-photos.mjs
Save photos without location data (EXIF). Only use photos of people who agreed to be on the site.
