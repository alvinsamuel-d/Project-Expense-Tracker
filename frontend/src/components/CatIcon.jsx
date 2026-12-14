import { iconFor } from '../lib/categoryIcons.js';

export default function CatIcon({ name, size = 40, solid = false }) {
  const { icon, hue } = iconFor(name);
  return (
    <span className="caticon" aria-hidden="true" style={{ width: size, height: size, fontSize: size * 0.5, background: solid ? `hsl(${hue} 62% 48%)` : `hsl(${hue} 70% 88%)`, color: solid ? '#fff' : `hsl(${hue} 45% 30%)` }}>{icon}</span>
  );
}
