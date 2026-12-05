import { useRef, useState } from "react";
import { useProject } from "../context/ProjectContext";

export default function useMutation() {
  const { clearError } = useProject();

  const pending = useRef(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const execute = async (action) => {
    if (pending.current) {
      return false;
    }

    pending.current = true;

    setBusy(true);
    setError("");

    try {
      clearError?.();

      const result = await action();

      if (result === null || result === false) {
        setError(
          "The operation could not be completed. Check the error message and try again."
        );

        return false;
      }

      return true;
    } catch {
      setError(
        "Something went wrong. Please try again."
      );

      return false;
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };

  return {
    busy,
    error,
    setError,
    execute,
  };
}
