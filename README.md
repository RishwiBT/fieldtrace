# FieldTrace

A phone web app for field officers in rice carbon projects. It runs in the browser with no server and no build step.

- One tab for each kind of record, from farmer and plot to harvest. Every record can be corrected, and each correction is noted.
- Plot outlines by GPS walk, by hand, from KML or KMZ files, or suggested from satellite pictures.
- Greenness from Sentinel-2, radar from Sentinel-1 and ground temperature from Sentinel-3.
- A cross-check of the plot against a survey-number parcel traced from a land map screenshot.
- A check that an ID and a land paper say the same thing. Photos are read on the phone and dropped. Only the last 4 digits of an ID are kept.
- Export to Excel, KML and zip. The app can read the layout of an Excel file you open on your phone and export in that layout.

All farmers, plots, papers and records in the app are invented samples. Satellite readings are real.

Records stay on the phone that entered them. The land map and paper checks do not prove ownership or identity.

## Credits

Contains modified Copernicus Sentinel data 2026, read from the open archives on AWS (Sentinel-2 COGs by Element 84, Sentinel-1 GRD by Sinergise, Sentinel-3 by MEEO).
Libraries: geotiff.js (MIT), Tesseract.js and Tesseract (Apache 2.0), jsQR (Apache 2.0). Land map screenshots come from the user; Bhuvan belongs to NRSC, ISRO.
