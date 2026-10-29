/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,

  /**
   * 응답 헤더. DEPLOY D5
   *
   * robots.txt 는 예의 있는 크롤러만 따른다. X-Robots-Tag 는 응답마다 붙어
   * robots.txt 를 읽지 않고 들어온 크롤러에도 적용된다. 둘을 함께 둔다.
   *
   * 나머지 헤더는 공개 URL 에서 기본적으로 켜 두는 것들이다.
   * CSP 는 Next 의 인라인 스크립트와 충돌할 수 있어 넣지 않았다 —
   * 필요하면 nonce 를 붙여 따로 검토한다.
   */
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          // MIME 스니핑을 막는다
          { key: "X-Content-Type-Options", value: "nosniff" },
          // 다른 사이트가 iframe 으로 감싸 클릭을 가로채지 못하게 한다
          { key: "X-Frame-Options", value: "DENY" },
          // 외부로 나갈 때 경로를 흘리지 않는다. 공유 토큰이 Referer 에 실리면 안 된다
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // 쓰지 않는 브라우저 기능을 끈다
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
