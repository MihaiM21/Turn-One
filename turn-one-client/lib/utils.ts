import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

/** The names `app/globals.css` adds. Without them a size counts as a colour, and two margins both stay. */
const merge = extendTailwindMerge({
  extend: {
    theme: {
      spacing: ["edge"],
      radius: ["chip", "key", "well", "card"],
      text: ["fine", "body", "title", "note", "lead", "figure"],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return merge(clsx(inputs))
}
