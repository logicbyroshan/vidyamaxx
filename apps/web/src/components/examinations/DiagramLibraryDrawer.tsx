import * as React from 'react';
import {
  VFBadge,
  VFButton,
  VFDrawer,
  VFInput,
  VFSearchBar,
  VFSelect,
  cn,
} from '@vidyafloww/ui';
import {
  Download,
  ImagePlus,
  Search,
  Shapes,
  Upload,
  Check,
  Settings2,
} from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';

export interface DiagramAsset {
  id: string;
  label: string;
  category: 'Math' | 'Science';
  dataUrl: string;
}

export interface EditableDiagramMeta {
  kind: 'custom-shape';
  shape: 'triangle' | 'rectangle' | 'circle' | 'axes';
  labelA: string;
  labelB: string;
  labelC: string;
}

function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;
}

export const BUILTIN_DIAGRAMS: DiagramAsset[] = [
  {
    id: 'math-right-tri',
    label: 'Right Triangle (A, B, C)',
    category: 'Math',
    dataUrl: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 180" width="260" height="180" font-family="Arial, sans-serif">
        <rect width="260" height="180" fill="#fff"/>
        <polygon points="50,145 210,145 50,35" fill="none" stroke="#111" stroke-width="2.2"/>
        <polyline points="50,127 68,127 68,145" fill="none" stroke="#111" stroke-width="1.6"/>
        <path d="M 182 145 A 28 28 0 0 0 188 129" fill="none" stroke="#111" stroke-width="1.4"/>
        <text x="34" y="34" font-size="14" font-weight="700">A</text>
        <text x="34" y="156" font-size="14" font-weight="700">B</text>
        <text x="216" y="156" font-size="14" font-weight="700">C</text>
        <text x="166" y="138" font-size="13">θ</text>
        <text x="120" y="165" font-size="12" fill="#333">Base</text>
        <text x="8" y="95" font-size="12" fill="#333">Perp.</text>
        <text x="135" y="80" font-size="12" fill="#333">Hyp.</text>
      </svg>
    `),
  },
  {
    id: 'math-eq-tri',
    label: 'Triangle (A, B, C)',
    category: 'Math',
    dataUrl: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 180" width="260" height="180" font-family="Arial, sans-serif">
        <rect width="260" height="180" fill="#fff"/>
        <polygon points="130,28 45,150 215,150" fill="none" stroke="#111" stroke-width="2.2"/>
        <line x1="78" y1="89" x2="182" y2="89" stroke="#555" stroke-width="1.6" stroke-dasharray="5,4"/>
        <text x="125" y="20" font-size="14" font-weight="700">A</text>
        <text x="28" y="158" font-size="14" font-weight="700">B</text>
        <text x="220" y="158" font-size="14" font-weight="700">C</text>
        <text x="60" y="92" font-size="13" font-weight="700">D</text>
        <text x="188" y="92" font-size="13" font-weight="700">E</text>
      </svg>
    `),
  },
  {
    id: 'math-circle',
    label: 'Circle (Radius & Chord)',
    category: 'Math',
    dataUrl: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 190" width="240" height="190" font-family="Arial, sans-serif">
        <rect width="240" height="190" fill="#fff"/>
        <circle cx="120" cy="95" r="72" fill="none" stroke="#111" stroke-width="2.2"/>
        <circle cx="120" cy="95" r="3" fill="#111"/>
        <line x1="120" y1="95" x2="192" y2="95" stroke="#111" stroke-width="1.8"/>
        <line x1="65" y1="141" x2="175" y2="141" stroke="#333" stroke-width="1.8"/>
        <text x="114" y="86" font-size="13" font-weight="700">O</text>
        <text x="150" y="88" font-size="13">r</text>
        <text x="48" y="148" font-size="13" font-weight="700">A</text>
        <text x="181" y="148" font-size="13" font-weight="700">B</text>
      </svg>
    `),
  },
  {
    id: 'math-axes',
    label: 'Coordinate Plane (x, y)',
    category: 'Math',
    dataUrl: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 200" width="240" height="200" font-family="Arial, sans-serif">
        <rect width="240" height="200" fill="#fff"/>
        <g stroke="#e5e7eb" stroke-width="1">
          <line x1="40" y1="20" x2="40" y2="180"/><line x1="80" y1="20" x2="80" y2="180"/>
          <line x1="160" y1="20" x2="160" y2="180"/><line x1="200" y1="20" x2="200" y2="180"/>
          <line x1="20" y1="40" x2="220" y2="40"/><line x1="20" y1="70" x2="220" y2="70"/>
          <line x1="20" y1="130" x2="220" y2="130"/><line x1="20" y1="160" x2="220" y2="160"/>
        </g>
        <line x1="20" y1="100" x2="220" y2="100" stroke="#111" stroke-width="2"/>
        <line x1="120" y1="180" x2="120" y2="20" stroke="#111" stroke-width="2"/>
        <polygon points="222,100 214,95 214,105" fill="#111"/>
        <polygon points="120,16 115,24 125,24" fill="#111"/>
        <text x="225" y="104" font-size="13" font-weight="700">X</text>
        <text x="126" y="18" font-size="13" font-weight="700">Y</text>
        <text x="106" y="116" font-size="12" font-weight="700">O</text>
        <text x="155" y="115" font-size="10">1</text>
        <text x="195" y="115" font-size="10">2</text>
        <text x="108" y="73" font-size="10">1</text>
        <text x="108" y="43" font-size="10">2</text>
      </svg>
    `),
  },
  {
    id: 'math-parallel',
    label: 'Parallel Lines & Transversal',
    category: 'Math',
    dataUrl: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 170" width="260" height="170" font-family="Arial, sans-serif">
        <rect width="260" height="170" fill="#fff"/>
        <line x1="25" y1="55" x2="235" y2="55" stroke="#111" stroke-width="2.2"/>
        <line x1="25" y1="120" x2="235" y2="120" stroke="#111" stroke-width="2.2"/>
        <line x1="175" y1="18" x2="85" y2="155" stroke="#111" stroke-width="2"/>
        <text x="239" y="59" font-size="13" font-weight="700">l</text>
        <text x="239" y="124" font-size="13" font-weight="700">m</text>
        <text x="178" y="20" font-size="13" font-weight="700">t</text>
        <text x="153" y="49" font-size="11">1</text>
        <text x="131" y="72" font-size="11">2</text>
        <text x="112" y="114" font-size="11">3</text>
        <text x="90" y="137" font-size="11">4</text>
      </svg>
    `),
  },
  {
    id: 'math-numberline',
    label: 'Number Line (-3 to 3)',
    category: 'Math',
    dataUrl: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 90" width="300" height="90" font-family="Arial, sans-serif">
        <rect width="300" height="90" fill="#fff"/>
        <line x1="20" y1="45" x2="280" y2="45" stroke="#111" stroke-width="2"/>
        <polygon points="16,45 25,40 25,50" fill="#111"/>
        <polygon points="284,45 275,40 275,50" fill="#111"/>
        ${[-3, -2, -1, 0, 1, 2, 3]
          .map((n, i) => {
            const x = 45 + i * 35;
            return `<line x1="${x}" y1="38" x2="${x}" y2="52" stroke="#111" stroke-width="1.8"/><text x="${x - 6}" y="70" font-size="12" font-weight="600">${n}</text>`;
          })
          .join('')}
      </svg>
    `),
  },
  {
    id: 'math-bar-chart',
    label: 'Bar Graph Template',
    category: 'Math',
    dataUrl: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 180" width="260" height="180" font-family="Arial, sans-serif">
        <rect width="260" height="180" fill="#fff"/>
        <line x1="40" y1="20" x2="40" y2="145" stroke="#111" stroke-width="2"/>
        <line x1="40" y1="145" x2="240" y2="145" stroke="#111" stroke-width="2"/>
        <rect x="60" y="85" width="30" height="60" fill="#d1d5db" stroke="#111" stroke-width="1.5"/>
        <rect x="108" y="45" width="30" height="100" fill="#9ca3af" stroke="#111" stroke-width="1.5"/>
        <rect x="156" y="65" width="30" height="80" fill="#d1d5db" stroke="#111" stroke-width="1.5"/>
        <rect x="204" y="95" width="30" height="50" fill="#9ca3af" stroke="#111" stroke-width="1.5"/>
        <text x="70" y="162" font-size="12">A</text>
        <text x="118" y="162" font-size="12">B</text>
        <text x="166" y="162" font-size="12">C</text>
        <text x="214" y="162" font-size="12">D</text>
      </svg>
    `),
  },
  {
    id: 'math-cuboid',
    label: 'Rectangle / Cuboid',
    category: 'Math',
    dataUrl: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 175" width="260" height="175" font-family="Arial, sans-serif">
        <rect width="260" height="175" fill="#fff"/>
        <rect x="45" y="60" width="130" height="80" fill="none" stroke="#111" stroke-width="2"/>
        <rect x="85" y="30" width="130" height="80" fill="none" stroke="#111" stroke-width="1.6" stroke-dasharray="5,4"/>
        <line x1="45" y1="60" x2="85" y2="30" stroke="#111" stroke-width="2"/>
        <line x1="175" y1="60" x2="215" y2="30" stroke="#111" stroke-width="2"/>
        <line x1="175" y1="140" x2="215" y2="110" stroke="#111" stroke-width="2"/>
        <line x1="45" y1="140" x2="85" y2="110" stroke="#111" stroke-width="1.4" stroke-dasharray="5,4"/>
        <text x="102" y="158" font-size="12" font-weight="700">l</text>
        <text x="200" y="132" font-size="12" font-weight="700">b</text>
        <text x="28" y="105" font-size="12" font-weight="700">h</text>
      </svg>
    `),
  },
  {
    id: 'sci-circuit',
    label: 'Simple Electric Circuit',
    category: 'Science',
    dataUrl: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 160" width="260" height="160" font-family="Arial, sans-serif">
        <rect width="260" height="160" fill="#fff"/>
        <polyline points="45,45 110,45" fill="none" stroke="#111" stroke-width="2"/>
        <polyline points="150,45 215,45 215,120 140,120" fill="none" stroke="#111" stroke-width="2"/>
        <polyline points="116,120 45,120 45,45" fill="none" stroke="#111" stroke-width="2"/>
        <circle cx="130" cy="45" r="20" fill="#fff" stroke="#111" stroke-width="2"/>
        <path d="M 118 45 Q 130 28 142 45" fill="none" stroke="#111" stroke-width="1.8"/>
        <line x1="122" y1="104" x2="122" y2="136" stroke="#111" stroke-width="2.5"/>
        <line x1="134" y1="112" x2="134" y2="128" stroke="#111" stroke-width="4"/>
        <text x="116" y="18" font-size="12" font-weight="700">Bulb</text>
        <text x="108" y="150" font-size="12" font-weight="700">Battery</text>
      </svg>
    `),
  },
  {
    id: 'sci-mirror',
    label: 'Concave Mirror Ray Diagram',
    category: 'Science',
    dataUrl: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 160" width="280" height="160" font-family="Arial, sans-serif">
        <rect width="280" height="160" fill="#fff"/>
        <line x1="20" y1="85" x2="260" y2="85" stroke="#111" stroke-width="1.5"/>
        <path d="M 225 25 Q 250 85 225 145" fill="none" stroke="#111" stroke-width="2.8"/>
        <circle cx="170" cy="85" r="3" fill="#111"/>
        <circle cx="115" cy="85" r="3" fill="#111"/>
        <text x="166" y="102" font-size="12" font-weight="700">F</text>
        <text x="110" y="102" font-size="12" font-weight="700">C</text>
        <text x="234" y="102" font-size="12" font-weight="700">P</text>
        <line x1="75" y1="85" x2="75" y2="45" stroke="#111" stroke-width="2"/>
        <polygon points="75,40 70,50 80,50" fill="#111"/>
        <line x1="75" y1="45" x2="233" y2="45" stroke="#555" stroke-width="1.4"/>
        <line x1="233" y1="45" x2="120" y2="128" stroke="#555" stroke-width="1.4"/>
      </svg>
    `),
  },
  {
    id: 'sci-prism',
    label: 'Glass Prism Refraction',
    category: 'Science',
    dataUrl: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 170" width="260" height="170" font-family="Arial, sans-serif">
        <rect width="260" height="170" fill="#fff"/>
        <polygon points="130,30 60,140 200,140" fill="#f8fafc" stroke="#111" stroke-width="2.2"/>
        <line x1="20" y1="108" x2="95" y2="86" stroke="#111" stroke-width="2"/>
        <line x1="95" y1="86" x2="168" y2="90" stroke="#444" stroke-width="1.8"/>
        <line x1="168" y1="90" x2="238" y2="120" stroke="#111" stroke-width="2"/>
        <text x="122" y="22" font-size="13" font-weight="700">A</text>
        <text x="44" y="150" font-size="13" font-weight="700">B</text>
        <text x="204" y="150" font-size="13" font-weight="700">C</text>
      </svg>
    `),
  },
  {
    id: 'sci-flask',
    label: 'Conical Lab Flask',
    category: 'Science',
    dataUrl: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 180" width="200" height="180" font-family="Arial, sans-serif">
        <rect width="200" height="180" fill="#fff"/>
        <path d="M 80 25 L 80 65 L 40 150 Q 38 158 48 158 L 152 158 Q 162 158 160 150 L 120 65 L 120 25" fill="none" stroke="#111" stroke-width="2.2"/>
        <line x1="74" y1="25" x2="126" y2="25" stroke="#111" stroke-width="2.2"/>
        <line x1="58" y1="118" x2="142" y2="118" stroke="#555" stroke-width="1.8" stroke-dasharray="5,3"/>
        <text x="80" y="142" font-size="12" fill="#333">Solution</text>
      </svg>
    `),
  },
];

export function buildCustomMathSvg(
  shape: 'triangle' | 'rectangle' | 'circle' | 'axes',
  labelA: string,
  labelB: string,
  labelC: string,
): string {
  const esc = (s: string) =>
    (s || '').replace(/[<>&"']/g, (ch) =>
      ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' })[ch] || ch,
    );
  if (shape === 'rectangle') {
    return svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 160" width="260" height="160" font-family="Arial, sans-serif">
        <rect width="260" height="160" fill="#fff"/>
        <rect x="45" y="35" width="170" height="90" fill="none" stroke="#111" stroke-width="2.2"/>
        <text x="118" y="146" font-size="13" font-weight="700">${esc(labelA || 'l = 10 cm')}</text>
        <text x="220" y="85" font-size="13" font-weight="700">${esc(labelB || 'b = 5 cm')}</text>
        <text x="110" y="25" font-size="12" fill="#444">${esc(labelC)}</text>
      </svg>
    `);
  }
  if (shape === 'circle') {
    return svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 180" width="240" height="180" font-family="Arial, sans-serif">
        <rect width="240" height="180" fill="#fff"/>
        <circle cx="120" cy="90" r="65" fill="none" stroke="#111" stroke-width="2.2"/>
        <circle cx="120" cy="90" r="3" fill="#111"/>
        <line x1="120" y1="90" x2="185" y2="90" stroke="#111" stroke-width="1.8"/>
        <text x="108" y="82" font-size="13" font-weight="700">${esc(labelA || 'O')}</text>
        <text x="142" y="82" font-size="12" font-weight="700">${esc(labelB || 'r = 7 cm')}</text>
        <text x="90" y="172" font-size="12" fill="#444">${esc(labelC)}</text>
      </svg>
    `);
  }
  if (shape === 'axes') {
    return svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 190" width="240" height="190" font-family="Arial, sans-serif">
        <rect width="240" height="190" fill="#fff"/>
        <line x1="20" y1="100" x2="220" y2="100" stroke="#111" stroke-width="2"/>
        <line x1="120" y1="175" x2="120" y2="20" stroke="#111" stroke-width="2"/>
        <line x1="60" y1="145" x2="185" y2="45" stroke="#111" stroke-width="1.8"/>
        <circle cx="160" cy="65" r="3.5" fill="#111"/>
        <text x="166" y="64" font-size="12" font-weight="700">${esc(labelA || 'P(x, y)')}</text>
        <text x="224" y="104" font-size="12" font-weight="700">${esc(labelB || 'X')}</text>
        <text x="125" y="18" font-size="12" font-weight="700">${esc(labelC || 'Y')}</text>
      </svg>
    `);
  }
  return svgToDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 180" width="260" height="180" font-family="Arial, sans-serif">
      <rect width="260" height="180" fill="#fff"/>
      <polygon points="50,145 210,145 50,35" fill="none" stroke="#111" stroke-width="2.2"/>
      <polyline points="50,127 68,127 68,145" fill="none" stroke="#111" stroke-width="1.6"/>
      <text x="115" y="164" font-size="13" font-weight="700">${esc(labelA || 'a = 4 cm')}</text>
      <text x="6" y="95" font-size="13" font-weight="700">${esc(labelB || 'b = 3 cm')}</text>
      <text x="135" y="80" font-size="13" font-weight="700">${esc(labelC || 'c = 5 cm')}</text>
    </svg>
  `);
}

interface SearchResultItem {
  title: string;
  url: string;
  thumbUrl: string;
}

const API_STORAGE_KEY = 'vidyafloww-exam-image-api';

export function DiagramLibraryDrawer({
  isOpen,
  onClose,
  onInsert,
  initialMeta,
}: {
  isOpen: boolean;
  onClose: () => void;
  onInsert: (dataUrl: string, caption: string, meta?: EditableDiagramMeta) => void;
  initialMeta?: EditableDiagramMeta | null;
}) {
  const { lang } = useTranslation();
  const t = (en: string, hi: string) => (lang === 'hi' ? hi : en);

  const [tab, setTab] = React.useState<'library' | 'create' | 'upload' | 'search'>('library');
  const [categoryFilter, setCategoryFilter] = React.useState<'All' | 'Math' | 'Science'>('All');

  // Custom Math Shape Builder
  const [shape, setShape] = React.useState<'triangle' | 'rectangle' | 'circle' | 'axes'>('triangle');
  const [labelA, setLabelA] = React.useState('a = 4 cm');
  const [labelB, setLabelB] = React.useState('b = 3 cm');
  const [labelC, setLabelC] = React.useState('c = 5 cm');

  React.useEffect(() => {
    if (!isOpen) return;
    if (initialMeta && initialMeta.kind === 'custom-shape') {
      setTab('create');
      setShape(initialMeta.shape);
      setLabelA(initialMeta.labelA);
      setLabelB(initialMeta.labelB);
      setLabelC(initialMeta.labelC);
    }
  }, [isOpen, initialMeta]);

  const customPreview = React.useMemo(
    () => buildCustomMathSvg(shape, labelA, labelB, labelC),
    [shape, labelA, labelB, labelC],
  );

  // Optional Image Search API (stored locally in browser only)
  const [showApiConfig, setShowApiConfig] = React.useState(false);
  const [customApiUrl, setCustomApiUrl] = React.useState(() => {
    try {
      return JSON.parse(localStorage.getItem(API_STORAGE_KEY) || '{}').url || '';
    } catch {
      return '';
    }
  });
  const [query, setQuery] = React.useState('');
  const [searching, setSearching] = React.useState(false);
  const [searchError, setSearchError] = React.useState<string | null>(null);
  const [results, setResults] = React.useState<SearchResultItem[]>([]);

  const saveApiSettings = () => {
    try {
      localStorage.setItem(API_STORAGE_KEY, JSON.stringify({ url: customApiUrl.trim() }));
    } catch {
      // Ignore storage errors
    }
    setShowApiConfig(false);
  };

  const handleSearch = async () => {
    const q = query.trim();
    if (!q) return;
    setSearching(true);
    setSearchError(null);
    setResults([]);
    try {
      if (customApiUrl.trim()) {
        // Optional user-configured image search endpoint returning { results: [{ title, url, thumbUrl? }] }
        const endpoint = customApiUrl.includes('{q}')
          ? customApiUrl.replace('{q}', encodeURIComponent(q))
          : `${customApiUrl}${customApiUrl.includes('?') ? '&' : '?'}q=${encodeURIComponent(q)}`;
        const res = await fetch(endpoint);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        const rawList: Array<Record<string, string>> = Array.isArray(json)
          ? json
          : json.results || json.items || json.hits || [];
        setResults(
          rawList.slice(0, 12).map((item) => ({
            title: item.title || item.tags || q,
            url: item.url || item.largeImageURL || item.webformatURL || item.src || '',
            thumbUrl: item.thumbUrl || item.webformatURL || item.url || item.src || '',
          })).filter((r) => Boolean(r.url)),
        );
      } else {
        // Free zero-key Wikimedia Commons search for educational diagrams
        const apiUrl =
          `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6` +
          `&gsrlimit=12&gsrsearch=${encodeURIComponent(q + ' diagram')}` +
          `&prop=imageinfo&iiprop=url|mime&iiurlwidth=360&format=json&origin=*`;
        const res = await fetch(apiUrl);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const pages = Object.values((data?.query?.pages || {}) as Record<string, any>);
        const mapped: SearchResultItem[] = pages
          .map((p) => {
            const info = p?.imageinfo?.[0];
            if (!info || !String(info.mime || '').startsWith('image/')) return null;
            return {
              title: String(p.title || q).replace(/^File:/i, '').replace(/\.[^.]+$/, ''),
              url: String(info.thumburl || info.url || ''),
              thumbUrl: String(info.thumburl || info.url || ''),
            };
          })
          .filter((x): x is SearchResultItem => Boolean(x && x.url));
        setResults(mapped);
      }
    } catch {
      setSearchError(
        t(
          'Unable to fetch reference images right now. You can still use the built-in diagrams or upload a file.',
          'अभी संदर्भ चित्र लोड नहीं हो सके। आप बिल्ट-इन डायग्राम या फ़ाइल अपलोड का उपयोग कर सकते हैं।',
        ),
      );
    } finally {
      setSearching(false);
    }
  };

  const handleFileUpload = (file?: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = String(ev.target?.result || '');
      if (dataUrl) {
        onInsert(dataUrl, file.name.replace(/\.[^.]+$/, ''));
        onClose();
      }
    };
    reader.readAsDataURL(file);
  };

  const visibleDiagrams = BUILTIN_DIAGRAMS.filter(
    (d) => categoryFilter === 'All' || d.category === categoryFilter,
  );

  return (
    <VFDrawer
      isOpen={isOpen}
      onClose={onClose}
      title={t('Diagrams & Images', 'डायग्राम और चित्र')}
      description={t(
        'Insert built-in Math/Science diagrams, draw a labeled shape, import an image, or search online.',
        'मैथ/साइंस डायग्राम जोड़ें, लेबल वाली आकृति बनाएँ, चित्र अपलोड करें या ऑनलाइन खोजें।',
      )}
      className="w-[720px] max-w-[96vw]"
      bodyClassName="p-4 space-y-3"
    >
      {/* Mode Switcher */}
      <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-[4px] border border-border/80 flex-wrap">
        {([
          { id: 'library', label: t('Library', 'लाइब्रेरी'), icon: <Shapes className="h-3.5 w-3.5" /> },
          { id: 'create', label: t('Create Math Shape', 'आकृति बनाएँ'), icon: <ImagePlus className="h-3.5 w-3.5" /> },
          { id: 'upload', label: t('Import File', 'फ़ाइल अपलोड'), icon: <Upload className="h-3.5 w-3.5" /> },
          { id: 'search', label: t('Web Search (Optional)', 'ऑनलाइन खोज'), icon: <Search className="h-3.5 w-3.5" /> },
        ] as const).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={cn(
              'px-3 py-1.5 text-xs font-bold rounded-[3px] flex items-center gap-1.5 cursor-pointer transition-colors',
              tab === item.id
                ? 'bg-white text-foreground border border-border shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </div>

      {/* 1. Built-in Common Diagrams Library */}
      {tab === 'library' && (
        <div className="space-y-3">
          <div className="flex items-center gap-1.5">
            {(['All', 'Math', 'Science'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={cn(
                  'px-2.5 py-1 rounded-[4px] text-xs font-bold border cursor-pointer transition-colors',
                  categoryFilter === cat
                    ? 'bg-primary text-white border-primary'
                    : 'bg-white text-slate-600 border-border hover:bg-slate-50',
                )}
              >
                {cat}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {visibleDiagrams.map((diag) => (
              <button
                key={diag.id}
                type="button"
                onClick={() => {
                  onInsert(diag.dataUrl, diag.label);
                  onClose();
                }}
                className="p-2.5 rounded-[4px] border border-border bg-white hover:border-primary hover:bg-orange-50/40 transition-colors cursor-pointer text-left space-y-2 group"
              >
                <div className="h-28 rounded-[3px] border border-border/60 bg-white flex items-center justify-center overflow-hidden p-1">
                  <img src={diag.dataUrl} alt={diag.label} className="max-h-full max-w-full object-contain" />
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-semibold text-foreground truncate">{diag.label}</span>
                  <VFBadge variant="outline" className="text-[10px] px-1.5 py-0 shrink-0">
                    {diag.category}
                  </VFBadge>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 2. Simple Custom Math Shape Creator */}
      {tab === 'create' && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <VFSelect
              label={t('Shape Type', 'आकृति चुनें')}
              size="sm"
              value={shape}
              onChange={(e) => {
                const next = String(e.target.value) as typeof shape;
                setShape(next);
                if (next === 'rectangle') {
                  setLabelA('l = 10 cm');
                  setLabelB('b = 5 cm');
                  setLabelC('Rectangle ABCD');
                } else if (next === 'circle') {
                  setLabelA('O');
                  setLabelB('r = 7 cm');
                  setLabelC('Circle with center O');
                } else if (next === 'axes') {
                  setLabelA('P(2, 3)');
                  setLabelB('X');
                  setLabelC('Y');
                } else {
                  setLabelA('a = 4 cm');
                  setLabelB('b = 3 cm');
                  setLabelC('c = 5 cm');
                }
              }}
              options={[
                { label: 'Right Triangle', value: 'triangle' },
                { label: 'Rectangle', value: 'rectangle' },
                { label: 'Circle', value: 'circle' },
                { label: 'Coordinate Axes & Point', value: 'axes' },
              ]}
            />
            <VFInput
              label={t('Label 1', 'लेबल 1')}
              value={labelA}
              onChange={(e) => setLabelA(e.target.value)}
            />
            <VFInput
              label={t('Label 2', 'लेबल 2')}
              value={labelB}
              onChange={(e) => setLabelB(e.target.value)}
            />
            <VFInput
              label={t('Label 3 / Title', 'लेबल 3')}
              value={labelC}
              onChange={(e) => setLabelC(e.target.value)}
            />
          </div>

          <div className="p-4 rounded-[4px] border border-border bg-white flex flex-col items-center justify-center gap-3">
            <img src={customPreview} alt="Custom math diagram preview" className="max-h-48 object-contain" />
            <VFButton
              size="sm"
              leftIcon={<Check className="h-3.5 w-3.5" />}
              onClick={() => {
                onInsert(customPreview, `${shape} diagram`, {
                  kind: 'custom-shape',
                  shape,
                  labelA,
                  labelB,
                  labelC,
                });
                onClose();
              }}
            >
              {initialMeta ? t('Update Diagram', 'डायग्राम अपडेट करें') : t('Insert Diagram', 'डायग्राम जोड़ें')}
            </VFButton>
          </div>
        </div>
      )}

      {/* 3. Import / Upload Local Image */}
      {tab === 'upload' && (
        <label className="flex flex-col items-center justify-center gap-2 p-10 rounded-[4px] border-2 border-dashed border-border bg-slate-50 hover:bg-slate-100 hover:border-primary/60 cursor-pointer transition-colors text-center">
          <Upload className="h-7 w-7 text-primary" />
          <span className="text-sm font-bold text-foreground">
            {t('Click to upload a diagram or image', 'डायग्राम या चित्र चुनने के लिए क्लिक करें')}
          </span>
          <span className="text-xs text-muted-foreground">
            PNG, JPG, SVG, or WebP — embedded directly into the exam paper
          </span>
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handleFileUpload(e.target.files?.[0])}
          />
        </label>
      )}

      {/* 4. Optional Web Reference Image Search */}
      {tab === 'search' && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <div className="flex-1">
              <VFSearchBar
                size="sm"
                showShortcut={false}
                value={query}
                onChange={(v) => setQuery(v)}
                onSearch={() => void handleSearch()}
                placeholder={t('Search diagram (e.g. human heart, plant cell, triangle)...', 'डायग्राम खोजें...')}
              />
            </div>
            <VFButton size="sm" isLoading={searching} onClick={() => void handleSearch()}>
              {t('Search', 'खोजें')}
            </VFButton>
            <VFButton
              size="sm"
              variant="outline"
              onClick={() => setShowApiConfig((v) => !v)}
              title={t('Optional Custom API', 'वैकल्पिक API सेटिंग')}
            >
              <Settings2 className="h-3.5 w-3.5" />
            </VFButton>
          </div>

          {showApiConfig && (
            <div className="p-3 rounded-[4px] bg-slate-50 border border-border space-y-2">
              <VFInput
                label={t('Optional Custom Image Search API URL (use {q} placeholder)', 'वैकल्पिक इमेज सर्च API URL')}
                value={customApiUrl}
                onChange={(e) => setCustomApiUrl(e.target.value)}
                placeholder="Leave blank to use free Wikimedia Commons search"
              />
              <div className="flex justify-end gap-2">
                <VFButton size="sm" variant="outline" onClick={() => setShowApiConfig(false)}>
                  {t('Cancel', 'रद्द करें')}
                </VFButton>
                <VFButton size="sm" onClick={saveApiSettings}>
                  {t('Save', 'सहेजें')}
                </VFButton>
              </div>
            </div>
          )}

          {searchError && (
            <p className="text-xs text-destructive bg-destructive/10 border border-destructive/25 rounded-[4px] p-2.5">
              {searchError}
            </p>
          )}

          {results.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-[380px] overflow-y-auto no-scrollbar">
              {results.map((item, idx) => (
                <div
                  key={`${item.url}-${idx}`}
                  className="p-2 rounded-[4px] border border-border bg-white space-y-2 flex flex-col justify-between"
                >
                  <div className="h-24 rounded-[3px] bg-slate-50 flex items-center justify-center overflow-hidden">
                    <img src={item.thumbUrl} alt={item.title} className="max-h-full max-w-full object-contain" />
                  </div>
                  <p className="text-[11px] font-semibold text-foreground line-clamp-1" title={item.title}>
                    {item.title}
                  </p>
                  <div className="flex items-center gap-1">
                    <VFButton
                      size="sm"
                      className="flex-1 h-7 text-[11px]"
                      onClick={() => {
                        onInsert(item.url, item.title);
                        onClose();
                      }}
                    >
                      {t('Insert', 'जोड़ें')}
                    </VFButton>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      download
                      className="h-7 w-7 rounded-[4px] border border-border bg-white hover:bg-slate-50 flex items-center justify-center shrink-0"
                      title={t('Download', 'डाउनलोड')}
                    >
                      <Download className="h-3.5 w-3.5 text-slate-600" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}

          {!searching && !searchError && results.length === 0 && (
            <p className="text-xs text-muted-foreground text-center py-6">
              {t(
                'Uses free Wikimedia Commons diagram search by default. Optionally connect your own API endpoint via the settings button.',
                'डिफ़ॉल्ट रूप से मुफ़्त Wikimedia Commons डायग्राम खोज उपयोग होती है।',
              )}
            </p>
          )}
        </div>
      )}
    </VFDrawer>
  );
}
