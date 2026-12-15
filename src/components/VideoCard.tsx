import type { Video } from '@/data/videos'
import { ClipBar, VideoStage } from '@/components/VideoStage'

export function thumbUrl(video: Pick<Video, 'id' | 'thumb'>) {
  return `https://i.ytimg.com/vi/${video.id}/${video.thumb}.jpg`
}

export function VideoCard({ video, orientation }: { video: Video; orientation: 'h' | 'v' }) {
  return (
    <li className={video.wide ? 'wide' : undefined}>
      <VideoStage videoId={video.id} playerTitle={video.playerTitle} orientation={orientation} round={orientation === 'h'}>
        <img src={thumbUrl(video)} alt={video.alt} width={video.thumbWidth} height={video.thumbHeight} loading="lazy" />
        <span className="play mono">{video.duration ? `Lire · ${video.duration}` : 'Lire'}</span>
        <ClipBar color={video.color} />
      </VideoStage>
      <div className="caption">
        <div className="caption-meta mono">
          <span className="channel">{video.channel}</span>
          {video.tag && <span>{video.tag}</span>}
        </div>
        <h3>{video.title}</h3>
        {video.description && <p>{video.description}</p>}
      </div>
    </li>
  )
}
