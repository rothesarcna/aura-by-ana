import { RemoteProjectProvider } from "./RemoteProjectProvider";
import { useAuth } from "./AuthContext";
import { useProject } from "./sharedProjectContext";

export function ProjectProvider({ children }) {
  const { user } = useAuth();
  if (!user) return null;
  return <RemoteProjectProvider key={user.id}>{children}</RemoteProjectProvider>;
}

export { useProject };
