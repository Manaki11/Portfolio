import { longs, shorts } from '@/data/videos'
import { VideoCard } from '@/components/VideoCard'

export function Longs() {
  return (
    <section id="longs" className="panel" aria-labelledby="titre-longs" tabIndex={-1}>
      <div className="ptabs">
        <h2 className="ptab" id="titre-longs">Vidéos longues</h2>
        <span className="ptab-r">Format horizontal 16:9, pour YouTube.</span>
      </div>
      <ul className="longs-grid">
        {longs.map((video) => <VideoCard key={video.id} video={video} orientation="h" />)}
      </ul>
    </section>
  )
}

export function Shorts() {
  return (
    <section id="shorts" className="panel" aria-labelledby="titre-shorts" tabIndex={-1}>
      <div className="ptabs">
        <h2 className="ptab" id="titre-shorts">Shorts</h2>
        <span className="ptab-r">Format vertical 9:16, pour YouTube Shorts et TikTok.</span>
      </div>
      <ul className="shorts-grid">
        {shorts.map((video) => <VideoCard key={video.id} video={video} orientation="v" />)}
      </ul>
    </section>
  )
}
