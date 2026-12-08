.PHONY: up down reset docker.up docker.down

up: docker.up

down: docker.down

docker.up:
	docker compose up --build $(if $(filter yes,$(background)),--detach --wait)
ifeq ($(background),yes)
ifeq ($(log),yes)
	docker compose logs -f
endif
endif

docker.down:
	docker compose down

reset:
	docker compose down --volumes
