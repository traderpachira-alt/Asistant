import { FormsProvider } from './forms';
import { Icon, useRoute } from './ui';
import { Today } from './screens/Today';
import { Workouts } from './screens/Workouts';
import { Progress } from './screens/Progress';
import { Settings } from './screens/Settings';

const TABS = [
  { path: '', label: 'Bugün', icon: 'today' },
  { path: 'antrenman', label: 'Antrenman', icon: 'dumbbell' },
  { path: 'gelisim', label: 'Gelişim', icon: 'chart' },
  { path: 'ayarlar', label: 'Ayarlar', icon: 'settings' },
];

export function App() {
  const [r0 = '', r1] = useRoute();
  const active = r0 === 'gun' ? '' : r0;

  let screen;
  switch (r0) {
    case 'antrenman':
      screen = <Workouts />;
      break;
    case 'gelisim':
      screen = <Progress />;
      break;
    case 'ayarlar':
      screen = <Settings section={r1} />;
      break;
    default:
      screen = <Today day={r0 === 'gun' ? r1 : undefined} />;
  }

  return (
    <FormsProvider>
      <main className="content">{screen}</main>
      <nav className="tabbar">
        {TABS.map((t) => (
          <a key={t.path} href={`#/${t.path}`} className={active === t.path ? 'on' : ''}>
            <span className="tab-icon">
              <Icon name={t.icon} />
            </span>
            <span>{t.label}</span>
          </a>
        ))}
      </nav>
    </FormsProvider>
  );
}
