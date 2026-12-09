import useGlassRef from './useGlassRef.js';

export default function GlassLayer({ className = '', ...props }) {
  const glassRef = useGlassRef();
  return <div {...props} ref={glassRef} className={`glass-layer ${className}`} />;
}
