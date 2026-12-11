import { useStore } from './store';
import { FormsProvider } from './forms';
import { Icon, useRoute } from './ui';
import { Home } from './screens/Home';
import { Calendar } from './screens/Calendar';
import { ClientDetail, Clients } from './screens/Clients';
import { Payments } from './screens/Payments';
import { Settings } from './screens/Settings';
import { LockScreen } from './screens/Lock';
import { overdueSessions } from './lib/ledger';

const TABS = [
  { path: '', label: 'Özet', icon: 'home' },
  { path: 'takvim', label: 'Takvim', icon: 'calendar' },
  { path: 'danisanlar', label: 'Danışanlar', icon: 'users' },
  { path: 'odemeler', label: 'Ödemeler', icon: 'wallet' },
  { path: 'ayarlar', label: 'Ayarlar', icon: 'settings' },
];

export function App() {
  const { locked, db } = useStore();
  const route = useRoute();
  if (locked) return <LockScreen />;

  const [r0 = '', r1] = route;
  const active = r0 === 'danisan' ? 'danisanlar' : r0;
  const overdue = overdueSessions(db).length;

  let screen;
  switch (r0) {
    case 'takvim':
      screen = <Calendar day={r1} />;
      break;
    case 'danisanlar':
      screen = <Clients />;
      break;
    case 'danisan':
      screen = <ClientDetail id={r1 ?? ''} />;
      break;
    case 'odemeler':
      screen = <Payments />;
      break;
    case 'ayarlar':
      screen = <Settings />;
      break;
    default:
      screen = <Home />;
  }

  return (
    <FormsProvider>
      <main className="content">{screen}</main>
      <nav className="tabbar">
        {TABS.map((t) => (
          <a key={t.path} href={`#/${t.path}`} className={active === t.path ? 'on' : ''}>
            <span className="tab-icon">
              <Icon name={t.icon} />
              {t.path === '' && overdue > 0 && <i className="badge">{overdue}</i>}
            </span>
            <span>{t.label}</span>
          </a>
        ))}
      </nav>
    </FormsProvider>
  );
}
