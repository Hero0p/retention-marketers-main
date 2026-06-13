import { useState, useEffect } from "react";
import { MessageCircle } from "lucide-react";
import { repliesApi } from "../api/replies";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";

export default function Replies() {
  const [replies, setReplies] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchReplies = async () => {
      try {
        setIsLoading(true);
        const data = await repliesApi.getReplies();
        setReplies(data);
      } catch (error) {
        // toast is omitted here to prevent spam, could add standard error handling
      } finally {
        setIsLoading(false);
      }
    };
    fetchReplies();
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-bold tracking-tight">Customer Replies</h2>
        <p className="text-muted-foreground">View all incoming messages from your campaigns</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>All Replies</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border">
            <table className="w-full text-sm text-left">
              <thead className="bg-muted text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Customer</th>
                  <th className="px-4 py-3 font-medium">Message</th>
                  <th className="px-4 py-3 font-medium">Campaign</th>
                  <th className="px-4 py-3 font-medium text-right">Received At</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {isLoading ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">
                      Loading replies...
                    </td>
                  </tr>
                ) : replies.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">
                      <div className="flex flex-col items-center justify-center space-y-2">
                        <MessageCircle className="h-8 w-8 text-muted-foreground/50" />
                        <span>No replies received yet.</span>
                      </div>
                    </td>
                  </tr>
                ) : (
                  replies.map((reply) => (
                    <tr key={reply.id} className="hover:bg-muted/50">
                      <td className="px-4 py-3 font-medium">
                        {reply.contact_name || reply.contact_phone}
                        <div className="text-xs text-muted-foreground font-normal">
                          {reply.contact_phone}
                        </div>
                      </td>
                      <td className="px-4 py-3 max-w-xs truncate">{reply.message}</td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {reply.campaign_name || "Direct Message"}
                      </td>
                      <td className="px-4 py-3 text-right text-muted-foreground">
                        {reply.created_at ? new Date(reply.created_at).toLocaleString() : "N/A"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
