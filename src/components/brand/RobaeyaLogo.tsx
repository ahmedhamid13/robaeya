import Image from "next/image";

interface RobaeyaLogoProps {
  size?: "sm" | "md" | "lg";
  showText?: boolean;
  subtitle?: string;
}

const SIZES = {
  sm: 36,
  md: 44,
  lg: 68,
};

export function RobaeyaLogo({
  size = "md",
  showText = true,
  subtitle,
}: RobaeyaLogoProps) {
  const px = SIZES[size];

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div
        className="relative shrink-0 overflow-hidden rounded-xl shadow-sm ring-1 ring-emerald-900/15"
        style={{ width: px, height: px }}
      >
        <Image
          src="/icons/icon-192x192.png"
          alt="شعار رباعية"
          width={px}
          height={px}
          className="h-full w-full object-cover"
          priority
        />
      </div>
      {showText && (
        <div className="flex flex-col leading-tight">
          <span
            className={`font-bold tracking-tight text-emerald-950 ${
              size === "lg"
                ? "text-2xl"
                : size === "md"
                  ? "text-lg"
                  : "text-base"
            }`}
          >
            رُبَاعِيَّة
          </span>
          {subtitle && (
            <span className="text-[11px] font-medium text-stone-500">
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
