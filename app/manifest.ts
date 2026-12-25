import type { MetadataRoute } from "next"

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? ""

export const dynamic = "force-static"

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Periods",
    short_name: "Periods",
    description: "Track your menstrual cycle, fertile days, and ovulation.",
    start_url: `${basePath}/`,
    display: "standalone",
    background_color: "#f6efe9",
    theme_color: "#b5446e",
    icons: [
      {
        src: `${basePath}/icon.svg`,
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  }
}
