import { cache } from "react";
import { notFound } from "next/navigation";
import { fetchRelatedVideosServer } from "@/data/videoData";
import VideoDetail, { videoMetadata } from "@/app/(inner layout)/videos/[video_id]/VideoDetail";
import { fetchVideoDetail } from "@/app/(inner layout)/videos/[video_id]/video-detail-data";

export const revalidate = 300;
export const dynamic = "error";
export const dynamicParams = true;

export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ video_id: string }> };

const getVideo = cache(async (id: string) => {
  const { video } = await fetchVideoDetail(id, { publicRender: true });
  if (!video) notFound();
  return video;
});

export async function generateMetadata({ params }: Props) {
  return videoMetadata(await getVideo((await params).video_id));
}

export default async function PublicVideoPage({ params }: Props) {
  const video = await getVideo((await params).video_id);
  const relatedVideos = await fetchRelatedVideosServer(video.id, video.topics, video.subtopics, null, 22, true);
  return <VideoDetail video={video} authToken={null} publicRelatedVideos={relatedVideos} />;
}
