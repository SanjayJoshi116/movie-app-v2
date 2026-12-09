import { useRef, useState } from "react";
import { Form, Input, Button, Typography, App, Alert } from "antd";
import axios from "axios";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { getApiError } from "../utils/apiError";
import { usePageTitle } from "../hooks/usePageTitle";
import { AuthStage } from "../components/AuthStage";
import { usePublicConfig } from "../hooks/usePublicConfig";

export default function RegisterPage() {
  usePageTitle("Create Account");
  const { register } = useAuth();
  const navigate = useNavigate();
  const { message } = App.useApp();
  const [loading, setLoading] = useState(false);
  const { registration } = usePublicConfig();
  // A submit refused as closed (the config read failed, or the mode changed).
  const [closedByServer, setClosedByServer] = useState(false);
  // The ref closes the gap before the disabled state renders (a fast double
  // Enter): a second POST would report "username exists" over a good signup.
  const submitting = useRef(false);

  const onFinish = async (values: { username: string; email: string; password: string; confirmPassword: string }) => {
    if (submitting.current) return;
    submitting.current = true;
    setLoading(true);
    try {
      await register(values.username, values.email, values.password);
      // A new account starts on the welcome page (taste-seed): rate a few
      // titles you've seen so For You has something to start from.
      navigate("/welcome", { replace: true });
    } catch (err: unknown) {
      if (axios.isAxiosError(err) && err.response?.status === 403) setClosedByServer(true);
      message.error(getApiError(err, "Registration failed."));
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  };

  if (registration === "closed" || closedByServer) {
    return (
      <AuthStage title="Create Account">
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message="Registration is closed on this server."
          description="Ask whoever runs it to create an account for you."
        />
        <Typography.Text type="secondary" style={{ display: "block", textAlign: "center" }}>
          Already have an account?{" "}
          <Link to="/login">Sign In</Link>
        </Typography.Text>
      </AuthStage>
    );
  }

  return (
    <AuthStage title="Create Account">
      <Form layout="vertical" onFinish={onFinish} requiredMark={false}>
        <Form.Item name="username" label="Username" rules={[{ required: true, message: "Enter a username" }]}>
          <Input size="large" autoComplete="username" />
        </Form.Item>
        <Form.Item name="email" label="Email" rules={[{ type: "email", message: "Enter a valid email" }]}>
          <Input size="large" autoComplete="email" />
        </Form.Item>
        <Form.Item
          name="password"
          label="Password"
          rules={[{ required: true, min: 8, message: "At least 8 characters" }]}
        >
          <Input.Password size="large" autoComplete="new-password" />
        </Form.Item>
        <Form.Item
          name="confirmPassword"
          label="Confirm Password"
          dependencies={["password"]}
          rules={[
            { required: true, message: "Please confirm your password" },
            ({ getFieldValue }) => ({
              validator(_, value) {
                if (!value || getFieldValue("password") === value) return Promise.resolve();
                return Promise.reject(new Error("Passwords do not match"));
              },
            }),
          ]}
        >
          <Input.Password size="large" autoComplete="new-password" />
        </Form.Item>
        <Form.Item>
          <Button type="primary" htmlType="submit" block size="large" loading={loading} disabled={loading}>
            Register
          </Button>
        </Form.Item>
      </Form>
      <Typography.Text type="secondary" style={{ display: "block", textAlign: "center" }}>
        Already have an account?{" "}
        <Link to="/login">Sign In</Link>
      </Typography.Text>
    </AuthStage>
  );
}
