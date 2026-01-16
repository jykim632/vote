export default function LoginLayout({
  children,
}: {
  children: React.ReactNode
}) {
  // 로그인 페이지는 사이드바 없이 표시
  return <>{children}</>
}
