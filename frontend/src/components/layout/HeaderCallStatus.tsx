'use client';

import { useWebphone } from '@/contexts/WebphoneContext';
import { useRouter } from 'next/navigation';
import { Phone } from 'lucide-react';
// Importando o CSS Module do Layout (ajuste o caminho se necessário)
import styles from '../../app/dashboard/layout.module.css';

export default function HeaderCallStatus() {
  const { inCall, duration, formatTime } = useWebphone();
  const router = useRouter();

  // Se não estiver em chamada, não mostra nada
  if (!inCall) return null;

  return (
    <button 
      onClick={() => router.push('/dashboard/webphone')}
      className={styles.callStatusBtn}
      title="Voltar para a chamada ativa"
    >
      {/* Indicador Pulsante */}
      <div className={styles.pulsingContainer}>
        <span className={styles.pulsingDot}></span>
        <span className={styles.solidDot}></span>
      </div>

      <Phone size={14} fill="currentColor" strokeWidth={2.5} />
      
      <span className={styles.timerText}>
        {formatTime(duration)}
      </span>
    </button>
  );
}