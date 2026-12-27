# 데이터 소스·대시보드·알림 규칙을 이미지에 넣는다 (컨테이너를 지워도 남는다)
FROM grafana/grafana:13.1.13
COPY provisioning /etc/grafana/provisioning
COPY dashboards /var/lib/grafana/dashboards
COPY alerting /etc/grafana/provisioning/alerting
