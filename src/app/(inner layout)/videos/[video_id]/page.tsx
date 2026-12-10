import { cache } from "react";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { Error401 } from "@/components/Error401";
import VideoDetail, { videoMetadata } from "./VideoDetail";
import { fetchVideoDetail } from "./video-detail-data";

type Props = { params: Promise<{ video_id: string }> };

const getVideo = cache(async (id: string) => {
  const authToken = (await cookies()).get("auth_token")?.value || null;
  return { ...await fetchVideoDetail(id, { authToken }), authToken };
});

export async function generateMetadata({ params }: Props) {
  const { video } = await getVideo((await params).video_id);
  return videoMetadata(video);
}

export default async function VideoPage({ params }: Props) {
  const { video, authToken, unauthorized } = await getVideo((await params).video_id);
  if (unauthorized) return <Error401 />;
  if (!video) notFound();
  return <VideoDetail video={video} authToken={authToken} />;
}
