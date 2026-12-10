import { motion } from "motion/react";
import { useLocation } from "react-router-dom";

/* thin bar that sweeps across the top every time you open a new page */
export default function RouteProgress() {
  const { pathname } = useLocation();
  return (
    <motion.div
      key={pathname}
      className="route-progress"
      initial={{ scaleX: 0, opacity: 1 }}
      animate={{ scaleX: 1, opacity: 0 }}
      transition={{ scaleX: { duration: 0.55, ease: "easeOut" }, opacity: { duration: 0.25, delay: 0.5 } }}
    />
  );
}
