import QRCode from 'qrcode';

/**
 * The QR code on a salon's printed counter card (#162): its booking link, as
 * an SVG drawn on the server, so the page ships no JavaScript for it. Ink on
 * white, whatever the theme, because it is going on paper; error correction
 * at M, which survives a smudge or a crease and keeps the modules large.
 */
export async function bookingQrSvg(
  url: string,
  colours: { ink: string; paper: string }
): Promise<string> {
  const svg = await QRCode.toString(url, {
    type: 'svg',
    errorCorrectionLevel: 'M',
    margin: 0,
    color: { dark: colours.ink, light: colours.paper },
  });
  // Fills whatever box holds it; the viewBox keeps it square and sharp.
  return svg.replace(
    '<svg ',
    '<svg width="100%" height="100%" role="img" aria-label="QR code for the booking link" '
  );
}
