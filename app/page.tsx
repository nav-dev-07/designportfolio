import Experience from '@/components/experience';

export default function Home() {
  return (
    <>
      <noscript>
        <style>{`.curtain,.stage{display:none!important}.experience{background:#3b1775}[data-chapter]{height:auto!important}.layer{position:relative!important;height:auto!important;opacity:1!important;transform:none!important}.flight{display:none}.flat-only{display:block!important;max-width:100%;height:auto}`}</style>
      </noscript>
      <Experience />
    </>
  );
}
