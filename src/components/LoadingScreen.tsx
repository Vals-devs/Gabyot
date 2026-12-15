interface LoadingScreenProps {
  visible: boolean;
}

export function LoadingScreen({ visible }: LoadingScreenProps) {
  return (
    <div
      className={`loading-curtain ${visible ? 'is-visible' : 'is-hidden'}`}
      aria-hidden={!visible}
    >
      <div className="loading-inner">
        <div className="loading-pulse" />
        <p className="loading-caption">Preparing 117 languages</p>
      </div>
    </div>
  );
}
