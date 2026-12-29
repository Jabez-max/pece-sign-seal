
'use client';

import { useEffect, useState } from 'react';
import { MessageCircle, ArrowUpRight } from 'lucide-react';

interface PublicMessageButtonProps {
  className?: string;
}

export default function PublicMessageButton({
  className = '',
}: PublicMessageButtonProps) {
  const [facebookUrl, setFacebookUrl] = useState('');

  useEffect(() => {
    let mounted = true;

    async function loadFacebookUrl() {
      try {
        const response = await fetch(
          '/api/public/site-settings',
          {
            method: 'GET',
            cache: 'no-store',
          }
        );

        if (!response.ok) return;

        const result = await response.json();

        if (
          mounted &&
          result.success &&
          typeof result.settings?.facebookUrl === 'string'
        ) {
          setFacebookUrl(result.settings.facebookUrl.trim());
        }
      } catch (error) {
        console.error('Unable to load Facebook page URL:', error);
      }
    }

    void loadFacebookUrl();

    return () => {
      mounted = false;
    };
  }, []);

  const hasFacebookUrl = facebookUrl.startsWith('https://');

  return (
    <a
      href={hasFacebookUrl ? facebookUrl : '#contact'}
      target={hasFacebookUrl ? '_blank' : undefined}
      rel={hasFacebookUrl ? 'noopener noreferrer' : undefined}
      className={className}
    >
      <MessageCircle size={17} />
      Message Us
      <ArrowUpRight size={15} />
    </a>
  );
}
