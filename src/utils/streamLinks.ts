export type StreamLinkKind =
  | 'hls'
  | 'video'
  | 'youtube'
  | 'twitch'
  | 'kick'
  | 'facebook'
  | 'vimeo'
  | 'dailymotion'
  | 'unknown';

export interface ParsedStreamLink {
  kind: StreamLinkKind;
  originalUrl: string;
  embedUrl?: string;
  mediaUrl?: string;
  providerLabel: string;
  /** True if pixels can be composited directly into the HTML5 canvas output */
  canvasDirect: boolean;
}

function getTwitchParentHost(): string {
  if (typeof window === 'undefined') return 'localhost';
  return window.location.hostname || 'localhost';
}

export function parseStreamLink(rawInput: string): ParsedStreamLink | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  // Strictly permit only http/https schemes (block javascript:, data:, file:, etc.)
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const pathname = parsed.pathname;

  // Direct HLS live streams (.m3u8)
  if (/\.m3u8(\?.*)?$/i.test(pathname + parsed.search)) {
    return {
      kind: 'hls',
      originalUrl: parsed.toString(),
      mediaUrl: parsed.toString(),
      providerLabel: 'Flux HLS',
      canvasDirect: true,
    };
  }

  // Direct video files / streams (.mp4, .webm, .ogg)
  if (/\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(pathname)) {
    return {
      kind: 'video',
      originalUrl: parsed.toString(),
      mediaUrl: parsed.toString(),
      providerLabel: 'Flux vidéo direct',
      canvasDirect: true,
    };
  }

  // YouTube (watch, live, shorts, youtu.be, embed)
  if (host === 'youtube.com' || host === 'm.youtube.com') {
    const v = parsed.searchParams.get('v');
    const liveMatch = pathname.match(/^\/(live|shorts|embed)\/([A-Za-z0-9_-]{6,20})/);
    const channelLiveMatch = pathname.match(/^\/@([A-Za-z0-9._-]+)\/live/);
    const videoId = v || liveMatch?.[2];
    if (videoId && /^[A-Za-z0-9_-]{6,20}$/.test(videoId)) {
      return {
        kind: 'youtube',
        originalUrl: parsed.toString(),
        embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0&modestbranding=1`,
        providerLabel: 'YouTube',
        canvasDirect: false,
      };
    }
    if (channelLiveMatch) {
      return {
        kind: 'youtube',
        originalUrl: parsed.toString(),
        embedUrl: `https://www.youtube.com/embed/live_stream?channel=${encodeURIComponent(channelLiveMatch[1])}&autoplay=1`,
        providerLabel: 'YouTube Live',
        canvasDirect: false,
      };
    }
  }
  if (host === 'youtu.be') {
    const id = pathname.replace(/^\//, '').split('/')[0];
    if (id && /^[A-Za-z0-9_-]{6,20}$/.test(id)) {
      return {
        kind: 'youtube',
        originalUrl: parsed.toString(),
        embedUrl: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&modestbranding=1`,
        providerLabel: 'YouTube',
        canvasDirect: false,
      };
    }
  }

  // Twitch channel or video
  if (host === 'twitch.tv' || host === 'm.twitch.tv') {
    const parent = encodeURIComponent(getTwitchParentHost());
    const videoMatch = pathname.match(/^\/videos\/(\d+)/);
    if (videoMatch) {
      return {
        kind: 'twitch',
        originalUrl: parsed.toString(),
        embedUrl: `https://player.twitch.tv/?video=${videoMatch[1]}&parent=${parent}&autoplay=true`,
        providerLabel: 'Twitch VOD',
        canvasDirect: false,
      };
    }
    const channel = pathname.replace(/^\//, '').split('/')[0];
    if (channel && /^[A-Za-z0-9_]{2,32}$/.test(channel)) {
      return {
        kind: 'twitch',
        originalUrl: parsed.toString(),
        embedUrl: `https://player.twitch.tv/?channel=${encodeURIComponent(channel)}&parent=${parent}&autoplay=true`,
        providerLabel: 'Twitch',
        canvasDirect: false,
      };
    }
  }

  // Kick channel
  if (host === 'kick.com') {
    const channel = pathname.replace(/^\//, '').split('/')[0];
    if (channel && /^[A-Za-z0-9_-]{2,32}$/.test(channel)) {
      return {
        kind: 'kick',
        originalUrl: parsed.toString(),
        embedUrl: `https://player.kick.com/${encodeURIComponent(channel)}`,
        providerLabel: 'Kick',
        canvasDirect: false,
      };
    }
  }

  // Vimeo
  if (host === 'vimeo.com') {
    const id = pathname.match(/^\/(\d+)/)?.[1];
    if (id) {
      return {
        kind: 'vimeo',
        originalUrl: parsed.toString(),
        embedUrl: `https://player.vimeo.com/video/${id}?autoplay=1`,
        providerLabel: 'Vimeo',
        canvasDirect: false,
      };
    }
  }

  // Dailymotion
  if (host === 'dailymotion.com' || host === 'dai.ly') {
    const id =
      host === 'dai.ly'
        ? pathname.replace(/^\//, '').split('/')[0]
        : pathname.match(/^\/video\/([A-Za-z0-9]+)/)?.[1];
    if (id && /^[A-Za-z0-9]+$/.test(id)) {
      return {
        kind: 'dailymotion',
        originalUrl: parsed.toString(),
        embedUrl: `https://www.dailymotion.com/embed/video/${id}?autoplay=1`,
        providerLabel: 'Dailymotion',
        canvasDirect: false,
      };
    }
  }

  // Facebook Live / video plugin
  if (host === 'facebook.com' || host === 'fb.watch') {
    return {
      kind: 'facebook',
      originalUrl: parsed.toString(),
      embedUrl: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(parsed.toString())}&show_text=false&autoplay=true`,
      providerLabel: 'Facebook Live',
      canvasDirect: false,
    };
  }

  return {
    kind: 'unknown',
    originalUrl: parsed.toString(),
    providerLabel: host,
    canvasDirect: false,
  };
}

export function buildMultiviewSecondScreenUrl(): string {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('multiview', '1');
  return url.toString();
}
