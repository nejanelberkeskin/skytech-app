"use client";

import Image from "next/image";
import { useId, useState } from "react";
import { youtubeEmbedUrl } from "@/lib/sites/releases";

interface Props {
  poster?: string;
  youtubeId: string;
  title: string;
  playLabel: { text: string; accessibleName: string };
  note: string;
}

/** No remote images, resource hints or iframe exist until the viewer presses play. */
export default function YouTubeLite({
  poster,
  youtubeId,
  title,
  playLabel,
  note,
}: Props) {
  const [playing, setPlaying] = useState(false);
  const noteId = useId();

  return (
    <div className="min-w-0">
      <div className="relative aspect-video overflow-hidden rounded-xl bg-[#10241a]">
        {playing ? (
          <iframe
            ref={(frame) => {
              frame?.focus();
            }}
            src={youtubeEmbedUrl(youtubeId)}
            title={title}
            allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            loading="lazy"
            className="absolute inset-0 h-full w-full border-0 focus-visible:outline-4 focus-visible:-outline-offset-4 focus-visible:outline-[#d8edb9]"
          />
        ) : (
          <button
            type="button"
            onClick={() => setPlaying(true)}
            aria-label={playLabel.accessibleName}
            aria-describedby={noteId}
            className="group absolute inset-0 flex min-h-11 min-w-11 w-full flex-col items-center justify-center gap-3 bg-[#10241a] px-4 text-white transition-colors hover:bg-[#173324] focus-visible:outline-4 focus-visible:-outline-offset-4 focus-visible:outline-[#d8edb9] sm:gap-4"
          >
            {poster && <>
              <Image src={poster} alt="" fill priority sizes="(min-width: 1280px) 1200px, 100vw" className="object-cover" />
              <span className="absolute inset-0 bg-linear-to-t from-black/75 via-transparent to-black/5" />
            </>}
            <span className={poster
              ? "absolute bottom-4 left-4 flex items-center gap-3 sm:bottom-8 sm:left-8"
              : "flex flex-col items-center gap-3"}>
            <span className="relative flex h-14 w-14 items-center justify-center rounded-full bg-[#1B6B3A] transition-colors group-hover:bg-[#14552d] sm:h-16 sm:w-16">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="ml-1 h-7 w-7"
                fill="currentColor"
              >
                <path d="M7 4.5v15l12-7.5z" />
              </svg>
            </span>
            <span className="relative text-sm font-semibold sm:text-base">
              {playLabel.text}
            </span>
            </span>
          </button>
        )}
      </div>
      <p
        id={noteId}
        className="mt-3 text-xs leading-relaxed text-[#3d5a3d] sm:text-sm"
      >
        {note}
      </p>
    </div>
  );
}
