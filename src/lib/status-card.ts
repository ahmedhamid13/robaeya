"use client";

export interface StatusCardOptions {
  isSolo: boolean;
  eventDateLabel: string;
  siteLabel?: string;
}

const CARD_WIDTH = 1080;
const CARD_HEIGHT = 1920;

const FOUR_DEEDS = [
  "الصيام",
  "اتباع الجنازة",
  "إطعام مسكين",
  "عيادة مريض",
] as const;

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawDiamond(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number
) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - size);
  ctx.lineTo(cx + size, cy);
  ctx.lineTo(cx, cy + size);
  ctx.lineTo(cx - size, cy);
  ctx.closePath();
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerRadius: number,
  innerRadius: number,
  points: number
) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerRadius : innerRadius;
    const angle = (Math.PI / points) * i - Math.PI / 2;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawCrescentEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number
) {
  ctx.save();

  // Soft golden aura behind emblem
  const halo = ctx.createRadialGradient(cx, cy, 10, cx, cy, 130);
  halo.addColorStop(0, "rgba(253, 230, 138, 0.24)");
  halo.addColorStop(0.55, "rgba(217, 119, 6, 0.1)");
  halo.addColorStop(1, "rgba(217, 119, 6, 0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, 130, 0, Math.PI * 2);
  ctx.fill();

  // Subtle decorative ring
  ctx.strokeStyle = "rgba(253, 230, 138, 0.32)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 86, 0, Math.PI * 2);
  ctx.stroke();

  // Golden crescent drawn via offscreen layer so cutout doesn't erase background
  const iconCanvas = document.createElement("canvas");
  iconCanvas.width = 200;
  iconCanvas.height = 200;
  const ictx = iconCanvas.getContext("2d");
  if (ictx) {
    const grad = ictx.createLinearGradient(50, 40, 150, 160);
    grad.addColorStop(0, "#fef3c7");
    grad.addColorStop(0.55, "#fde68a");
    grad.addColorStop(1, "#d97706");

    ictx.fillStyle = grad;
    ictx.beginPath();
    ictx.arc(96, 100, 48, 0, Math.PI * 2);
    ictx.fill();

    ictx.globalCompositeOperation = "destination-out";
    ictx.beginPath();
    ictx.arc(118, 90, 40, 0, Math.PI * 2);
    ictx.fill();

    ictx.globalCompositeOperation = "source-over";
    ictx.fillStyle = "#fde68a";
    drawStar(ictx, 128, 76, 14, 6, 4);
    ictx.fill();

    ctx.drawImage(iconCanvas, cx - 100, cy - 100);
    iconCanvas.width = 0;
    iconCanvas.height = 0;
  }

  ctx.restore();
}

function resolveLoadedFonts(): { sans: string; serif: string } {
  const fallbackSans = '"Cairo", system-ui, -apple-system, sans-serif';
  const fallbackSerif = '"Amiri", "Cairo", Georgia, serif';

  if (typeof window === "undefined") {
    return { sans: fallbackSans, serif: fallbackSerif };
  }

  const rootStyle = getComputedStyle(document.documentElement);
  const cairoVar = rootStyle.getPropertyValue("--font-cairo").trim();
  const amiriVar = rootStyle.getPropertyValue("--font-amiri").trim();

  return {
    sans: cairoVar ? `${cairoVar}, ${fallbackSans}` : fallbackSans,
    serif: amiriVar ? `${amiriVar}, ${fallbackSerif}` : fallbackSerif,
  };
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  startY: number,
  maxWidth: number,
  lineHeight: number
): number {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);

  let y = startY;
  for (const line of lines) {
    ctx.fillText(line, cx, y);
    y += lineHeight;
  }
  return y;
}

/**
 * Generates a crisp 1080×1920 (9:16) vertical PNG status card celebrating
 * completion of a Robaeya. Contains zero personal member names for privacy.
 */
export async function generateStatusCardBlob(
  options: StatusCardOptions
): Promise<Blob> {
  if (typeof document === "undefined") {
    throw new Error("Status card generation is only supported in the browser.");
  }

  const { sans, serif } = resolveLoadedFonts();

  // Explicitly trigger Amiri & Cairo font downloads even on pages without font-serif text
  if (document.fonts) {
    try {
      await Promise.allSettled([
        document.fonts.load(`700 48px ${serif}`),
        document.fonts.load(`700 34px ${sans}`),
        document.fonts.ready,
      ]);
    } catch {
      // Proceed with fallback fonts if font loading fails
    }
  }

  const canvas = document.createElement("canvas");
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("تعذر إنشاء سياق الرسم على المتصفح.");
  }

  ctx.direction = "rtl";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // 1. Rich emerald vertical gradient background (#064e3b -> #042f2e)
  const bgGrad = ctx.createLinearGradient(0, 0, 0, CARD_HEIGHT);
  bgGrad.addColorStop(0, "#064e3b");
  bgGrad.addColorStop(0.55, "#04382f");
  bgGrad.addColorStop(1, "#042f2e");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // Subtle top radial emerald glow
  const topGlow = ctx.createRadialGradient(
    CARD_WIDTH / 2,
    260,
    40,
    CARD_WIDTH / 2,
    260,
    620
  );
  topGlow.addColorStop(0, "rgba(16, 185, 129, 0.2)");
  topGlow.addColorStop(1, "rgba(6, 78, 59, 0)");
  ctx.fillStyle = topGlow;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // Subtle geometric Islamic diamond dot lattice
  ctx.fillStyle = "rgba(253, 230, 138, 0.045)";
  const spacing = 54;
  for (let y = 90; y < CARD_HEIGHT - 90; y += spacing) {
    for (let x = 90; x < CARD_WIDTH - 90; x += spacing) {
      drawDiamond(ctx, x, y, 2.5);
      ctx.fill();
    }
  }

  // 2. Subtle gold geometric border frame (outer + inner + corner diamonds)
  const frameGrad = ctx.createLinearGradient(56, 56, CARD_WIDTH - 56, CARD_HEIGHT - 56);
  frameGrad.addColorStop(0, "rgba(253, 230, 138, 0.55)");
  frameGrad.addColorStop(0.5, "rgba(217, 119, 6, 0.4)");
  frameGrad.addColorStop(1, "rgba(253, 230, 138, 0.55)");

  ctx.strokeStyle = frameGrad;
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, 56, 56, CARD_WIDTH - 112, CARD_HEIGHT - 112, 48);
  ctx.stroke();

  ctx.strokeStyle = "rgba(253, 230, 138, 0.22)";
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, 78, 78, CARD_WIDTH - 156, CARD_HEIGHT - 156, 36);
  ctx.stroke();

  ctx.fillStyle = "rgba(253, 230, 138, 0.65)";
  const cornerInset = 114;
  for (const [cx, cy] of [
    [cornerInset, cornerInset],
    [CARD_WIDTH - cornerInset, cornerInset],
    [cornerInset, CARD_HEIGHT - cornerInset],
    [CARD_WIDTH - cornerInset, CARD_HEIGHT - cornerInset],
  ]) {
    drawDiamond(ctx, cx, cy, 7);
    ctx.fill();
  }

  // 3. Top golden crescent & star emblem
  drawCrescentEmblem(ctx, CARD_WIDTH / 2, 238);

  // 4. Bold Arabic brand title «رُبَاعِيَّة»
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.3)";
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = "#fef3c7";
  ctx.font = `700 112px ${serif}`;
  ctx.fillText("رُبَاعِيَّة", CARD_WIDTH / 2, 415);
  ctx.restore();

  // Decorative gold divider with center diamond
  ctx.strokeStyle = "rgba(253, 230, 138, 0.45)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(CARD_WIDTH / 2 - 210, 495);
  ctx.lineTo(CARD_WIDTH / 2 - 22, 495);
  ctx.moveTo(CARD_WIDTH / 2 + 22, 495);
  ctx.lineTo(CARD_WIDTH / 2 + 210, 495);
  ctx.stroke();

  ctx.fillStyle = "#fde68a";
  drawDiamond(ctx, CARD_WIDTH / 2, 495, 8);
  ctx.fill();

  // 5. Celebration subtitle
  const subtitle = options.isSolo
    ? "تقبّل الله — أتممت رُبَاعِيَّتي اليوم"
    : "تقبّل الله — أتممنا رُبَاعِيَّة اليوم";

  ctx.fillStyle = "#ffffff";
  ctx.font = `800 46px ${sans}`;
  const afterSubtitleY = drawWrappedText(
    ctx,
    subtitle,
    CARD_WIDTH / 2,
    588,
    840,
    66
  );

  ctx.fillStyle = "#a7f3d0";
  ctx.font = `600 28px ${sans}`;
  ctx.fillText(
    "الحمد لله الذي بنعمته تتمّ الصالحات",
    CARD_WIDTH / 2,
    afterSubtitleY + 14
  );

  // 6. The 4 deeds summary pills (2 × 2 grid)
  const pillW = 408;
  const pillH = 114;
  const gapX = 28;
  const gapY = 26;
  const gridStartX = (CARD_WIDTH - (pillW * 2 + gapX)) / 2;
  const gridStartY = 768;

  FOUR_DEEDS.forEach((deed, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    // Place first item on the right in RTL visual order
    const x = col === 0 ? gridStartX + pillW + gapX : gridStartX;
    const y = gridStartY + row * (pillH + gapY);

    ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
    drawRoundedRect(ctx, x, y, pillW, pillH, 28);
    ctx.fill();

    ctx.strokeStyle = "rgba(253, 230, 138, 0.34)";
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, x, y, pillW, pillH, 28);
    ctx.stroke();

    // Small golden check circle on the right side of the pill
    const badgeCx = x + pillW - 52;
    const badgeCy = y + pillH / 2;
    ctx.fillStyle = "rgba(217, 119, 6, 0.9)";
    ctx.beginPath();
    ctx.arc(badgeCx, badgeCy, 22, 0, Math.PI * 2);
    ctx.fill();

    // Crisp checkmark inside circle
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(badgeCx - 9, badgeCy + 1);
    ctx.lineTo(badgeCx - 2, badgeCy + 8);
    ctx.lineTo(badgeCx + 10, badgeCy - 7);
    ctx.stroke();

    // Deed label
    ctx.fillStyle = "#fef3c7";
    ctx.font = `700 34px ${sans}`;
    ctx.textAlign = "right";
    ctx.fillText(deed, badgeCx - 38, badgeCy + 2);
    ctx.textAlign = "center";
  });

  // 7. Hadith Quote Box
  const quoteX = 118;
  const quoteY = 1110;
  const quoteW = CARD_WIDTH - 236;
  const quoteH = 300;

  ctx.fillStyle = "rgba(2, 44, 34, 0.56)";
  drawRoundedRect(ctx, quoteX, quoteY, quoteW, quoteH, 36);
  ctx.fill();

  ctx.strokeStyle = "rgba(253, 230, 138, 0.36)";
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, quoteX, quoteY, quoteW, quoteH, 36);
  ctx.stroke();

  ctx.fillStyle = "#fde68a";
  ctx.font = `700 48px ${serif}`;
  drawWrappedText(
    ctx,
    "«ما اجتَمَعنَ في امرِئٍ إلَّا دَخَلَ الجَنَّةَ»",
    CARD_WIDTH / 2,
    quoteY + 112,
    quoteW - 72,
    72
  );

  ctx.fillStyle = "#d1fae5";
  ctx.font = `600 30px ${sans}`;
  ctx.fillText("— رواه مسلم", CARD_WIDTH / 2, quoteY + 238);

  // 8. Arabic Date Pill
  if (options.eventDateLabel.trim()) {
    ctx.font = `700 32px ${sans}`;
    const dateText = options.eventDateLabel.trim();
    const measured = ctx.measureText(dateText).width;
    const datePillW = Math.min(CARD_WIDTH - 200, Math.max(360, measured + 96));
    const datePillH = 78;
    const datePillX = (CARD_WIDTH - datePillW) / 2;
    const datePillY = 1484;

    ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
    drawRoundedRect(ctx, datePillX, datePillY, datePillW, datePillH, 999);
    ctx.fill();

    ctx.strokeStyle = "rgba(167, 243, 208, 0.28)";
    ctx.lineWidth = 1.5;
    drawRoundedRect(ctx, datePillX, datePillY, datePillW, datePillH, 999);
    ctx.stroke();

    ctx.fillStyle = "#ecfdf5";
    ctx.fillText(dateText, CARD_WIDTH / 2, datePillY + datePillH / 2 + 2);
  }

  // 9. Bottom URL & subtle tagline
  ctx.strokeStyle = "rgba(253, 230, 138, 0.22)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(220, 1650);
  ctx.lineTo(CARD_WIDTH - 220, 1650);
  ctx.stroke();

  const siteLabel = options.siteLabel?.trim() || "robaeya.vercel.app";
  ctx.save();
  ctx.direction = "ltr";
  ctx.fillStyle = "rgba(253, 230, 138, 0.9)";
  ctx.font = `700 32px ${sans}`;
  ctx.fillText(siteLabel, CARD_WIDTH / 2, 1712);
  ctx.restore();

  ctx.fillStyle = "rgba(167, 243, 208, 0.72)";
  ctx.font = `600 24px ${sans}`;
  ctx.fillText("تطبيق رُبَاعِيَّة", CARD_WIDTH / 2, 1768);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        // Release GPU backing-store memory immediately (especially important on iOS Safari)
        canvas.width = 0;
        canvas.height = 0;
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error("تعذر تصدير صورة بطاقة الحالة."));
        }
      },
      "image/png",
      1
    );
  });
}
