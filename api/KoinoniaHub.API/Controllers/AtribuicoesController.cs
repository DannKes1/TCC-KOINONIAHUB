using KoinoniaHub.API.Aplicacao.DTOs.Requisicoes;
using KoinoniaHub.API.Aplicacao.Seguranca;
using KoinoniaHub.API.Aplicacao.Servicos.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace KoinoniaHub.API.Controllers
{
    [ApiController]
    [Route("api/atribuicoes")]
    [Authorize]
    public class AtribuicoesController : ControllerBase
    {
        private readonly IAtribuicaoServico _servico;
        private readonly IAutorizacaoEbdServico _autorizacao;

        public AtribuicoesController(IAtribuicaoServico servico, IAutorizacaoEbdServico autorizacao)
        {
            _servico = servico;
            _autorizacao = autorizacao;
        }

        [HttpPost]
        [Authorize(Roles = "Admin,Pastor,Superintendente")]
        public async Task<IActionResult> Criar([FromBody] AtribuicaoCriarRequisicaoDto dto)
        {
            var igrejaId = UsuarioAutenticado.ObterIgrejaId(User);

            try
            {
                var resposta = await _servico.CriarAsync(igrejaId, dto);
                return Ok(resposta);
            }
            catch (InvalidOperationException ex)
            {
                return BadRequest(new { mensagem = ex.Message });
            }
        }

        // RNFs 21.1 e 23.1: a lista de todas as atribuições da igreja e a consulta avulsa por
        // id são da gestão (a tela de Atribuições é restrita a ela); a resposta traz o perfil
        // da conta de cada pessoa (RNF 21.5).
        [HttpGet]
        [Authorize(Roles = "Admin,Pastor,Superintendente")]
        public async Task<IActionResult> Listar()
        {
            var igrejaId = UsuarioAutenticado.ObterIgrejaId(User);
            var resposta = await _servico.ListarAsync(igrejaId);
            return Ok(resposta);
        }

        // A lista da turma também serve à aba Aulas e à Página da Turma do Professor (lista
        // de professores da aula): exige gestão ou perfil Professor com atribuição ativa na
        // turma (RNF 21.4); turma de outra igreja ou inexistente → 404.
        [HttpGet("departamento/{departamentoId:int}")]
        public async Task<IActionResult> ListarPorDepartamento([FromRoute] int departamentoId, [FromQuery] string? funcao, [FromQuery] bool? ativo)
        {
            var igrejaId = UsuarioAutenticado.ObterIgrejaId(User);
            var usuarioId = UsuarioAutenticado.ObterUsuarioId(User);
            var perfil = UsuarioAutenticado.ObterPerfil(User);

            try
            {
                await _autorizacao.GarantirAcessoDepartamentoAsync(igrejaId, usuarioId, perfil, departamentoId);
            }
            catch (UnauthorizedAccessException ex)
            {
                return StatusCode(StatusCodes.Status403Forbidden, new { mensagem = ex.Message });
            }
            catch (InvalidOperationException ex)
            {
                return BadRequest(new { mensagem = ex.Message });
            }

            var resposta = await _servico.ListarPorDepartamentoAsync(igrejaId, departamentoId, funcao, ativo);

            // O perfil da conta de cada pessoa só serve ao aviso da aba Atribuições, que é da
            // gestão (RNF 21.5); o professor da turma vê a equipe sem o perfil dos colegas.
            if (!Perfis.EhAdministrativo(perfil))
            {
                foreach (var atribuicao in resposta)
                    atribuicao.PerfilConta = null;
            }

            return Ok(resposta);
        }

        [HttpGet("{id:int}")]
        [Authorize(Roles = "Admin,Pastor,Superintendente")]
        public async Task<IActionResult> ObterPorId([FromRoute] int id)
        {
            var igrejaId = UsuarioAutenticado.ObterIgrejaId(User);
            var resposta = await _servico.ObterPorIdAsync(igrejaId, id);
            return resposta is null ? NotFound() : Ok(resposta);
        }

        [HttpPut("{id:int}")]
        [Authorize(Roles = "Admin,Pastor,Superintendente")]
        public async Task<IActionResult> Atualizar([FromRoute] int id, [FromBody] AtribuicaoAtualizarRequisicaoDto dto)
        {
            var igrejaId = UsuarioAutenticado.ObterIgrejaId(User);

            try
            {
                var ok = await _servico.AtualizarAsync(igrejaId, id, dto);
                return ok ? NoContent() : NotFound();
            }
            catch (InvalidOperationException ex)
            {
                return BadRequest(new { mensagem = ex.Message });
            }
        }

        [HttpPatch("{id:int}/encerrar")]
        [Authorize(Roles = "Admin,Pastor,Superintendente")]
        public async Task<IActionResult> Encerrar([FromRoute] int id)
        {
            var igrejaId = UsuarioAutenticado.ObterIgrejaId(User);

            var ok = await _servico.EncerrarAsync(igrejaId, id);
            return ok ? NoContent() : NotFound();
        }
    }
}