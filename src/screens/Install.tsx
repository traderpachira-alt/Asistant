import { Icon } from '../ui';

export function InstallGuide({ compact }: { compact?: boolean }) {
  return (
    <ol className={`steps ${compact ? 'small' : ''}`}>
      <li>
        Bu sayfayı <strong>Safari</strong> ile açın (Chrome vb. değil).
      </li>
      <li>
        Alttaki <strong>Paylaş</strong> düğmesine dokunun <Icon name="share" size={16} />
      </li>
      <li>
        Listeyi kaydırıp <strong>“Ana Ekrana Ekle”</strong> seçeneğine dokunun.
      </li>
      <li>
        Sağ üstte <strong>“Ekle”</strong> deyin. Artık ana ekrandaki <strong>Asistan</strong> simgesinden tam ekran açılır, internetsiz de çalışır.
      </li>
    </ol>
  );
}
