import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { toast } from "sonner";
import { CheckCircle2, AlertCircle } from "lucide-react";
import { whatsappApi } from "../api/whatsapp";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "../components/ui/card";

const connectSchema = z.object({
  phone_number_id: z.string().min(5, "Phone Number ID is required"),
  access_token: z.string().min(20, "A valid Access Token is required"),
});

type ConnectForm = z.infer<typeof connectSchema>;

export default function WhatsAppSettings() {
  const [status, setStatus] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isConnecting, setIsConnecting] = useState(false);

  const { register, handleSubmit, formState: { errors } } = useForm<ConnectForm>({
    resolver: zodResolver(connectSchema),
  });

  const fetchStatus = async () => {
    try {
      setIsLoading(true);
      const data = await whatsappApi.getStatus();
      setStatus(data);
    } catch (error) {
      toast.error("Failed to fetch WhatsApp status");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchStatus();
  }, []);

  const onSubmit = async (data: ConnectForm) => {
    try {
      setIsConnecting(true);
      await whatsappApi.connect(data);
      toast.success("WhatsApp account connected successfully!");
      fetchStatus();
    } catch (error: any) {
      toast.error(error.response?.data?.detail || "Failed to connect WhatsApp account");
    } finally {
      setIsConnecting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className="text-3xl font-bold tracking-tight">WhatsApp Settings</h2>
        <p className="text-muted-foreground">Connect your Meta App to start sending messages</p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Connection Status</CardTitle>
            <CardDescription>Current state of your WhatsApp integration</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-center justify-center py-6">
            {isLoading ? (
              <div>Checking status...</div>
            ) : status?.connected ? (
              <div className="flex flex-col items-center text-center space-y-4">
                <div className="h-16 w-16 rounded-full bg-primary/20 flex items-center justify-center">
                  <CheckCircle2 className="h-8 w-8 text-primary" />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-primary">Connected</h3>
                  <p className="text-muted-foreground mt-1">
                    Your account is ready to send messages.
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center text-center space-y-4">
                <div className="h-16 w-16 rounded-full bg-yellow-100 flex items-center justify-center">
                  <AlertCircle className="h-8 w-8 text-yellow-600" />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-yellow-600">Not Connected</h3>
                  <p className="text-sm text-muted-foreground mt-1">
                    Please provide your credentials to connect.
                  </p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Connect Account</CardTitle>
            <CardDescription>Enter your Meta Developer app credentials</CardDescription>
          </CardHeader>
          <form onSubmit={handleSubmit(onSubmit)}>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="phone_number_id">Phone Number ID</Label>
                <Input 
                  id="phone_number_id" 
                  placeholder="e.g. 102030405060" 
                  {...register("phone_number_id")}
                />
                {errors.phone_number_id && (
                  <p className="text-xs text-destructive">{errors.phone_number_id.message}</p>
                )}
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="access_token">System User Access Token</Label>
                <Input 
                  id="access_token" 
                  type="password"
                  placeholder="EAAB..." 
                  {...register("access_token")}
                />
                {errors.access_token && (
                  <p className="text-xs text-destructive">{errors.access_token.message}</p>
                )}
                <p className="text-xs text-muted-foreground mt-1">
                  Use a permanent system user token, not a temporary test token.
                </p>
              </div>
            </CardContent>
            <CardFooter>
              <Button type="submit" className="w-full" disabled={isConnecting}>
                {isConnecting ? "Connecting..." : "Connect WhatsApp"}
              </Button>
            </CardFooter>
          </form>
        </Card>
      </div>
    </div>
  );
}
