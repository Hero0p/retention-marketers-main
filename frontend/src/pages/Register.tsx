import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { authApi } from "../api/auth";
import { useAuthStore } from "../store/authStore";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Field } from "../components/ui/label";
import { Alert } from "../components/ui/feedback";
import { getErrorMessage } from "../lib/errors";

const registerSchema = z.object({
  name: z.string().trim().min(2, "Company name must be at least 2 characters"),
  email: z.string().email("Please enter a valid email"),
  password: z.string().min(6, "Password must be at least 6 characters").max(128, "Password is too long"),
});

type RegisterForm = z.infer<typeof registerSchema>;

export default function Register() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const setAuth = useAuthStore((s) => s.setAuth);

  const { register, handleSubmit, formState: { errors } } = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = async (data: RegisterForm) => {
    try {
      setIsLoading(true);
      setError(null);
      await authApi.register({ company_name: data.name, email: data.email, password: data.password });
      // Sign the user straight in instead of making them retype credentials.
      const res = await authApi.login({ email: data.email, password: data.password });
      const user = await authApi.me(res.access_token);
      setAuth(res.access_token, user);
      toast.success("Your workspace is ready");
      navigate("/");
    } catch (err) {
      setError(getErrorMessage(err, "Registration failed"));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">Create your workspace</h1>
        <p className="text-sm text-muted-foreground">Start sending WhatsApp campaigns in minutes.</p>
      </div>

      {error && <Alert tone="danger">{error}</Alert>}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Field label="Company name" htmlFor="name" error={errors.name?.message}>
          <Input id="name" placeholder="Acme Inc." autoComplete="organization" aria-invalid={!!errors.name} {...register("name")} disabled={isLoading} />
        </Field>
        <Field label="Work email" htmlFor="email" error={errors.email?.message}>
          <Input id="email" type="email" autoComplete="email" placeholder="you@company.com" aria-invalid={!!errors.email} {...register("email")} disabled={isLoading} />
        </Field>
        <Field label="Password" htmlFor="password" error={errors.password?.message} hint="At least 6 characters.">
          <Input id="password" type="password" autoComplete="new-password" placeholder="Create a password" aria-invalid={!!errors.password} {...register("password")} disabled={isLoading} />
        </Field>
        <Button className="w-full" type="submit" loading={isLoading}>
          {isLoading ? "Creating workspace…" : "Create account"}
        </Button>
      </form>

      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link to="/login" className="font-medium text-primary hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
