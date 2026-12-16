# Robot BICE → Oportunicars. Chromium real (Playwright) con pantalla virtual (Xvfb).
FROM mcr.microsoft.com/playwright/python:v1.49.0-noble
ENV PYTHONUNBUFFERED=1 TZ=America/Santiago ROBOT_VISIBLE=1 ROBOT_DATOS=/datos
RUN pip install --no-cache-dir playwright==1.49.0 httpx==0.27.2
WORKDIR /app
COPY robot.py .
RUN useradd -m robot && mkdir -p /datos && chown robot /datos
USER robot
VOLUME ["/datos"]
ENTRYPOINT ["xvfb-run", "-a", "--server-args=-screen 0 1280x900x24", "python", "robot.py"]
