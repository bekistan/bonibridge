import { Suspense } from "react";
import SignUpForm from "./signup-form";

function SignUpFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-indigo-50 via-white to-purple-50 p-4">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gray-200">
            <div className="h-7 w-7 animate-pulse rounded bg-gray-300" />
          </div>
          <div className="mx-auto mb-2 h-7 w-40 animate-pulse rounded bg-gray-200" />
          <div className="mx-auto h-5 w-48 animate-pulse rounded bg-gray-100" />
        </div>
        <div className="rounded-2xl border-2 border-gray-200 bg-white p-8 shadow-lg">
          <div className="space-y-4">
            <div className="h-20 animate-pulse rounded bg-gray-100" />
            <div className="h-20 animate-pulse rounded bg-gray-100" />
            <div className="h-20 animate-pulse rounded bg-gray-100" />
            <div className="h-12 animate-pulse rounded bg-gray-200" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function SignUpPage() {
  return (
    <Suspense fallback={<SignUpFallback />}>
      <SignUpForm />
    </Suspense>
  );
}
