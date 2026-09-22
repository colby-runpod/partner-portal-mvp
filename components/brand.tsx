export function RunpodLockup({ height = 22 }: { height?: number }) {
  return (
    <img
      className="lockup"
      src="/brand/logo-black.svg"
      alt="Runpod"
      style={{ height, width: "auto" }}
    />
  );
}

export function RunpodMark({ size = 40 }: { size?: number }) {
  return (
    <img
      src="/brand/icon-purple.webp"
      alt=""
      width={size}
      height={size}
      className="cube"
    />
  );
}
