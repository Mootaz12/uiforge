# uiforge

A small language model answers with interfaces. The model writes **A2UI Express**, the agent compiles and validates it into **A2UI v1.0** messages, and a React renderer displays them. Button actions go back to the model for the next turn.

```text
Browser (@a2ui/react) <--SSE--> agent (Node) <--OpenAI-compatible API--> vLLM
```

## Run locally

The single root `compose.yaml` runs vLLM, the agent, and the web client. Runtime settings are read from the root `.env` file. It pins the official image `vllm/vllm-openai:v0.35.0` and uses `Qwen/Qwen2.5-3B-Instruct`. Running it requires an NVIDIA GPU and NVIDIA Container Toolkit on the Docker host.

```bash
cp .env.example .env
docker compose up --build -d
```

The first run downloads the model. Open <http://localhost:8080>; vLLM's API is bound to `127.0.0.1:8000` on the host. Edit `.env` to change settings; the same `MODEL_ID` value is passed to vLLM and the agent.

```bash
docker compose ps
docker compose logs -f llm agent web
docker compose down
```

Model files are cached under `.data/hf-cache` locally.

## Deploy to AWS

Terraform in [`infra/aws`](infra/aws) creates one public `t3.micro` EC2 host in one availability zone. Docker Compose runs Web, Agent, and vLLM on that host. Port `4173` is public; Agent and vLLM remain local to the host. AWS NAT Gateway, NLB, and extra model EBS volume are removed.

![uiforge AWS infrastructure diagram](infra/aws/architecture.svg)

Terraform defaults to `Qwen/Qwen2.5-0.5B-Instruct`, `t3.micro`, and `us-east-1`. AWS Free Tier eligibility, regional availability, CPU model support, and public IPv4 charges must be checked for the account.

Prerequisites:

- Terraform 1.6 or newer.
- AWS credentials with EC2, VPC, IAM, and SSM permissions.
- An account region that offers `t3.micro` and the Ubuntu 24.04 AMI.
- Push the desired source revision to GitHub before deployment.

Deploy from `infra/aws`:

```bash
terraform init
terraform fmt -check
terraform validate
terraform plan -out=tfplan
terraform apply tfplan
terraform output client_url
```

The initial boot takes several minutes while Docker images and the model download. Open `terraform output -raw client_url` after the web container is healthy.

Connect to the host without SSH:

```bash
aws ssm start-session --target "$(terraform output -raw instance_id)" --region "$(terraform output -raw aws_region)"
```

Host-side checks:

```bash
cd /opt/uiforge/app
docker compose ps
docker compose logs -f llm agent web
tail -f /var/log/uiforge-bootstrap.log
```

### AWS configuration

Terraform defaults to `Qwen/Qwen2.5-0.5B-Instruct`, `t3.micro`, and `us-east-1`. Override these in a local `infra/aws/terraform.tfvars` file if needed.

### Cost and security

- `t3.micro`, 30 GB gp2 EBS, IAM, VPC, and SSM may be covered by account/region Free Tier limits, but limits vary.
- Public IPv4 and usage outside Free Tier limits may incur charges.
- Port `4173` is public. Agent and vLLM remain reachable only inside the host.
- Administration uses Systems Manager; no SSH port or SSH key is configured.

## Agent configuration

| Variable           | Default                    | Description                                                             |
| ------------------ | -------------------------- | ----------------------------------------------------------------------- |
| `LLM_BASE_URL`     | `http://localhost:8000/v1` | OpenAI-compatible vLLM endpoint                                         |
| `LLM_MODEL`        | `Qwen/Qwen2.5-3B-Instruct` | Must match `MODEL_ID` served by vLLM                                    |
| `A2UI_COMPONENTS`  | all components             | Comma-separated catalog subset, e.g. `Card,Column,Row,Text,Button,List` |
| `A2UI_STREAM`      | `false`                    | Stream progressive components when `true`                               |
| `A2UI_MAX_RETRIES` | `2`                        | Buffered validation retries                                             |

`agent/test/fake-llm.mjs` provides an OpenAI-compatible test server for testing the UI pipeline without downloading a model.

## Versions

`@a2ui/agent` 0.3.0, `@a2ui/web_core` 0.17.0, `@a2ui/react` 0.17.0 (A2UI protocol v1.0)
